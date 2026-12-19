// Dual-engine John Pork matcher:
// 1. Primary: TensorFlow.js MobileNet v2 semantic embeddings (robust to phone camera angle, lighting, screen glare)
// 2. Fallback: Pure-JS HSV histogram + spatial normalized cross-correlation (works offline / without CDN)
(function (global) {
  const MOBILENET_THRESHOLD = 0.57;
  const LOCAL_THRESHOLD = 0.62;

  let mobilenetModel = null;
  let refEmbeddings = []; // Normalized Float32Array vectors for reference variants
  let refLocalFeatures = []; // Fallback local visual signatures
  let engineMode = 'loading'; // 'loading' | 'ai' | 'local'

  function drawCroppedCanvas(source, cropRatio, flipX, targetSize) {
    const sw = source.naturalWidth || source.videoWidth || source.width;
    const sh = source.naturalHeight || source.videoHeight || source.height;
    const minSide = Math.min(sw, sh);
    const cropSize = Math.round(minSide * cropRatio);
    const sx = Math.round((sw - cropSize) / 2);
    const sy = Math.round((sh - cropSize) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (flipX) {
      ctx.translate(targetSize, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, sx, sy, cropSize, cropSize, 0, 0, targetSize, targetSize);
    return canvas;
  }

  function normalizeVector(vec) {
    let sumSq = 0;
    for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
    const norm = Math.sqrt(sumSq) || 1;
    const out = new Float32Array(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
    return out;
  }

  function cosineSimilarity(a, b) {
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
    return dot;
  }

  // --- Local Pure-JS Visual Signature Fallback ---
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    return [h, s, max];
  }

  function extractLocalFeatures(canvas) {
    const size = canvas.width;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, size, size).data;

    // 1. 48-bin HSV color histogram (12 hue x 2 sat x 2 val)
    const hist = new Float32Array(48);
    // 2. Grayscale + red-green opponent spatial grid (downsampled to 16x16)
    const gridLuma = new Float32Array(size * size);
    const gridPink = new Float32Array(size * size);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const [h, s, v] = rgbToHsv(r, g, b);
      const hBin = Math.min(11, Math.floor(h / 30));
      const sBin = s > 0.25 ? 1 : 0;
      const vBin = v > 0.45 ? 1 : 0;
      hist[hBin * 4 + sBin * 2 + vBin] += 1;

      gridLuma[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      gridPink[p] = r - 0.5 * g - 0.5 * b;
    }

    return {
      hist: normalizeVector(hist),
      luma: normalizeZeroMean(gridLuma),
      pink: normalizeZeroMean(gridPink)
    };
  }

  function normalizeZeroMean(arr) {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    const mean = sum / arr.length;
    let sumSq = 0;
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i] - mean;
      out[i] = v;
      sumSq += v * v;
    }
    const norm = Math.sqrt(sumSq) || 1;
    for (let i = 0; i < out.length; i++) out[i] /= norm;
    return out;
  }

  function compareLocal(featA, featB) {
    const histSim = Math.max(0, cosineSimilarity(featA.hist, featB.hist));
    const lumaSim = Math.max(0, cosineSimilarity(featA.luma, featB.luma));
    const pinkSim = Math.max(0, cosineSimilarity(featA.pink, featB.pink));
    return 0.42 * histSim + 0.30 * lumaSim + 0.28 * pinkSim;
  }

  function computeEmbedding(canvas) {
    return global.tf.tidy(() => {
      const activation = mobilenetModel.infer(canvas, true);
      const data = activation.dataSync();
      return normalizeVector(data);
    });
  }

  async function init(referenceImgEl, onStatusChange) {
    // Wait until reference image is loaded
    if (!referenceImgEl.complete || referenceImgEl.naturalWidth === 0) {
      await new Promise((resolve, reject) => {
        referenceImgEl.addEventListener('load', resolve, { once: true });
        referenceImgEl.addEventListener('error', reject, { once: true });
      });
    }

    // Build local fallback signatures immediately so scanning works right away
    refLocalFeatures = [
      extractLocalFeatures(drawCroppedCanvas(referenceImgEl, 1.0, false, 24)),
      extractLocalFeatures(drawCroppedCanvas(referenceImgEl, 0.72, false, 24)),
      extractLocalFeatures(drawCroppedCanvas(referenceImgEl, 1.0, true, 24))
    ];

    engineMode = 'local';
    if (onStatusChange) onStatusChange('local', 'Local Vision ready • upgrading AI…');

    // Attempt to load MobileNet v2 for high-accuracy semantic matching
    try {
      if (global.tf && global.mobilenet) {
        mobilenetModel = await global.mobilenet.load({ version: 2, alpha: 1.0 });
        refEmbeddings = [
          computeEmbedding(drawCroppedCanvas(referenceImgEl, 1.0, false, 224)),
          computeEmbedding(drawCroppedCanvas(referenceImgEl, 0.72, false, 224)),
          computeEmbedding(drawCroppedCanvas(referenceImgEl, 1.0, true, 224))
        ];
        engineMode = 'ai';
        if (onStatusChange) onStatusChange('ai', 'AI Pork Vision ready');
        return;
      }
    } catch (err) {
      console.warn('MobileNet unavailable, staying on local vision:', err);
    }

    if (onStatusChange) onStatusChange('local', 'Local Pork Vision ready');
  }

  async function scanImage(sourceEl) {
    if (engineMode === 'ai' && mobilenetModel && refEmbeddings.length > 0) {
      // Check full frame, medium center crop, and tight center crop
      const crops = [1.0, 0.72, 0.50];
      let bestScore = 0;

      for (const ratio of crops) {
        const canvas = drawCroppedCanvas(sourceEl, ratio, false, 224);
        const emb = computeEmbedding(canvas);
        for (const ref of refEmbeddings) {
          const sim = cosineSimilarity(emb, ref);
          if (sim > bestScore) bestScore = sim;
        }
      }

      const percent = Math.max(0, Math.min(99, Math.round(bestScore * 100)));
      return {
        isMatch: bestScore >= MOBILENET_THRESHOLD,
        score: bestScore,
        percent,
        engine: 'ai'
      };
    }

    // Fallback: local visual signature matching
    const crops = [1.0, 0.75, 0.55];
    let bestScore = 0;
    for (const ratio of crops) {
      const canvas = drawCroppedCanvas(sourceEl, ratio, false, 24);
      const feat = extractLocalFeatures(canvas);
      for (const ref of refLocalFeatures) {
        const sim = compareLocal(feat, ref);
        if (sim > bestScore) bestScore = sim;
      }
    }

    const percent = Math.max(0, Math.min(99, Math.round(bestScore * 100)));
    return {
      isMatch: bestScore >= LOCAL_THRESHOLD,
      score: bestScore,
      percent,
      engine: 'local'
    };
  }

  global.PorkScanner = {
    init,
    scanImage,
    getMode: () => engineMode
  };
})(window);

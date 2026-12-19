(function () {
  const POINTS_PER_PORK = 25;

  // DOM elements
  const engineStatus = document.getElementById('engineStatus');
  const headerPoints = document.getElementById('headerPoints');
  const headerPointsPill = document.getElementById('headerPointsPill');

  const tabButtons = document.querySelectorAll('.nav-btn');
  const tabPanels = {
    scan: document.getElementById('tab-scan'),
    gallery: document.getElementById('tab-gallery')
  };
  const navGalleryBadge = document.getElementById('navGalleryBadge');

  const viewfinderCard = document.getElementById('viewfinderCard');
  const cameraVideo = document.getElementById('cameraVideo');
  const previewImage = document.getElementById('previewImage');
  const cameraPlaceholder = document.getElementById('cameraPlaceholder');
  const cameraError = document.getElementById('cameraError');
  const referenceImg = document.getElementById('referenceImg');
  const reticleOverlay = document.getElementById('reticleOverlay');
  const scanBusyOverlay = document.getElementById('scanBusyOverlay');

  const startCameraBtn = document.getElementById('startCameraBtn');
  const shutterBtn = document.getElementById('shutterBtn');
  const flipCameraBtn = document.getElementById('flipCameraBtn');
  const fileInput = document.getElementById('fileInput');

  const resultBanner = document.getElementById('resultBanner');
  const resultThumb = document.getElementById('resultThumb');
  const resultTitle = document.getElementById('resultTitle');
  const resultBadge = document.getElementById('resultBadge');
  const resultSub = document.getElementById('resultSub');
  const resultGalleryBtn = document.getElementById('resultGalleryBtn');

  const galleryCount = document.getElementById('galleryCount');
  const galleryCountLabel = document.getElementById('galleryCountLabel');
  const galleryPoints = document.getElementById('galleryPoints');
  const rankPill = document.getElementById('rankPill');
  const galleryGrid = document.getElementById('galleryGrid');
  const galleryEmpty = document.getElementById('galleryEmpty');
  const goScanBtn = document.getElementById('goScanBtn');

  const targetChip = document.getElementById('targetChip');
  const targetModal = document.getElementById('targetModal');
  const closeTargetModal = document.getElementById('closeTargetModal');

  const lightboxModal = document.getElementById('lightboxModal');
  const closeLightbox = document.getElementById('closeLightbox');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxMeta = document.getElementById('lightboxMeta');
  const lightboxDownload = document.getElementById('lightboxDownload');
  const lightboxDelete = document.getElementById('lightboxDelete');

  const confettiCanvas = document.getElementById('confettiCanvas');

  // State
  let mediaStream = null;
  let facingMode = 'environment';
  let isScanning = false;
  let galleryItems = [];
  let activeLightboxItem = null;

  function getRank(count) {
    if (count === 0) return 'Pork Rookie';
    if (count < 3) return 'Snout Scout';
    if (count < 7) return 'Pork Hunter';
    if (count < 15) return 'Certified Porker';
    return 'John Pork Legend';
  }

  function switchTab(tabName) {
    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    Object.entries(tabPanels).forEach(([name, panel]) => {
      panel.classList.toggle('active', name === tabName);
    });
  }

  function updateScoreUI(animate = false) {
    const count = galleryItems.length;
    const points = count * POINTS_PER_PORK;

    headerPoints.textContent = String(points);
    galleryCount.textContent = String(count);
    galleryCountLabel.textContent = count === 1 ? 'Pork Scanned' : 'Porks Scanned';
    galleryPoints.textContent = String(points);
    rankPill.textContent = getRank(count);

    if (count > 0) {
      navGalleryBadge.textContent = String(count);
      navGalleryBadge.hidden = false;
    } else {
      navGalleryBadge.hidden = true;
    }

    if (animate) {
      headerPointsPill.classList.remove('bump');
      void headerPointsPill.offsetWidth;
      headerPointsPill.classList.add('bump');
      setTimeout(() => headerPointsPill.classList.remove('bump'), 350);
    }
  }

  function renderGallery() {
    galleryGrid.innerHTML = '';
    updateScoreUI(false);

    if (galleryItems.length === 0) {
      galleryEmpty.hidden = false;
      galleryGrid.hidden = true;
      return;
    }

    galleryEmpty.hidden = true;
    galleryGrid.hidden = false;

    const total = galleryItems.length;
    galleryItems.forEach((item, index) => {
      const porkNumber = total - index;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      card.setAttribute('aria-label', `View Pork #${porkNumber}`);

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = `Scanned John Pork #${porkNumber}`;
      img.loading = 'lazy';

      const overlay = document.createElement('div');
      overlay.className = 'gallery-card-overlay';
      overlay.innerHTML = `<span>#${porkNumber}</span><span class="card-pts">+${item.points} pts</span>`;

      card.appendChild(img);
      card.appendChild(overlay);
      card.addEventListener('click', () => openLightbox(item, porkNumber));
      galleryGrid.appendChild(card);
    });
  }

  function openLightbox(item, porkNumber) {
    activeLightboxItem = item;
    lightboxTitle.textContent = `Pork #${porkNumber}`;
    lightboxImg.src = item.dataUrl;
    const dateStr = new Date(item.timestamp).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    lightboxMeta.textContent = `Captured ${dateStr} • ${item.percent}% match • +${item.points} points`;
    lightboxDownload.href = item.dataUrl;
    lightboxDownload.download = `john-pork-${porkNumber}.jpg`;
    lightboxModal.hidden = false;
  }

  function closeLightboxModal() {
    lightboxModal.hidden = true;
    activeLightboxItem = null;
  }

  async function startCamera(requestedFacing = facingMode) {
    stopCamera();
    cameraError.hidden = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraError.textContent = 'Live camera needs HTTPS or a supported browser. Use "Take / Upload Photo" below!';
      cameraError.hidden = false;
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 1280 }
        },
        audio: false
      });
      facingMode = requestedFacing;
      cameraVideo.srcObject = mediaStream;
      await cameraVideo.play();

      previewImage.hidden = true;
      cameraPlaceholder.hidden = true;
      cameraVideo.hidden = false;
      reticleOverlay.hidden = false;
      shutterBtn.disabled = false;
      flipCameraBtn.disabled = false;
    } catch (err) {
      cameraError.textContent = 'Could not open camera (' + (err.name || 'permission denied') + '). You can still use "Take / Upload Photo"!';
      cameraError.hidden = false;
    }
  }

  function stopCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    cameraVideo.srcObject = null;
  }

  // Capture the exact photo taken (preserving aspect ratio, capped at 1200px for crisp & fast IndexedDB storage)
  function captureExactDataUrl(sourceEl) {
    const sw = sourceEl.naturalWidth || sourceEl.videoWidth;
    const sh = sourceEl.naturalHeight || sourceEl.videoHeight;
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sourceEl, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.86);
  }

  function showResult(isMatch, dataUrl, percent) {
    resultBanner.hidden = false;
    resultBanner.classList.toggle('match', isMatch);
    resultBanner.classList.toggle('miss', !isMatch);
    resultThumb.src = dataUrl;

    if (isMatch) {
      resultTitle.textContent = 'John Pork Detected!';
      resultBadge.textContent = `+${POINTS_PER_PORK} PTS`;
      resultSub.textContent = `${percent}% match — your exact photo is now in Pork Gallery.`;
      resultGalleryBtn.hidden = false;
    } else {
      resultTitle.textContent = 'No John Pork Found';
      resultBadge.textContent = `${percent}% match`;
      resultSub.textContent = 'Point clearly at a picture of John Pork and scan again.';
      resultGalleryBtn.hidden = true;
    }
  }

  async function processCapture(sourceEl) {
    if (isScanning) return;
    isScanning = true;
    viewfinderCard.classList.add('scanning');
    scanBusyOverlay.hidden = false;
    shutterBtn.disabled = true;

    try {
      const exactPhotoUrl = captureExactDataUrl(sourceEl);
      const result = await window.PorkScanner.scanImage(sourceEl);

      if (result.isMatch) {
        const entry = await window.PorkStorage.addPork({
          dataUrl: exactPhotoUrl,
          timestamp: Date.now(),
          percent: result.percent,
          points: POINTS_PER_PORK,
          engine: result.engine
        });
        galleryItems.unshift(entry);
        renderGallery();
        updateScoreUI(true);
        showResult(true, exactPhotoUrl, result.percent);
        launchConfetti();
        if (navigator.vibrate) navigator.vibrate([35, 30, 55]);
      } else {
        showResult(false, exactPhotoUrl, result.percent);
        if (navigator.vibrate) navigator.vibrate(70);
      }
    } catch (err) {
      console.error('Scan failed:', err);
      resultBanner.hidden = false;
      resultBanner.classList.remove('match');
      resultBanner.classList.add('miss');
      resultTitle.textContent = 'Scan Error';
      resultBadge.textContent = 'Retry';
      resultSub.textContent = 'Could not read that image. Try another shot.';
      resultGalleryBtn.hidden = true;
    } finally {
      isScanning = false;
      viewfinderCard.classList.remove('scanning');
      scanBusyOverlay.hidden = true;
      if (mediaStream) shutterBtn.disabled = false;
    }
  }

  function handleFileUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        if (!mediaStream) {
          previewImage.src = reader.result;
          previewImage.hidden = false;
          cameraPlaceholder.hidden = true;
        }
        await processCapture(img);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // Lightweight confetti burst on a match
  function launchConfetti() {
    const ctx = confettiCanvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    confettiCanvas.width = window.innerWidth * dpr;
    confettiCanvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#ff8fb1', '#ff5c8d', '#4ade80', '#fde047', '#ffffff'];
    const particles = Array.from({ length: 42 }, () => ({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 80,
      y: window.innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 11 - 4,
      size: Math.random() * 6 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      life: 1
    }));

    function frame() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35;
        p.rot += p.vrot;
        p.life -= 0.018;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (alive) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
    requestAnimationFrame(frame);
  }

  // Event Listeners
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  startCameraBtn.addEventListener('click', () => startCamera('environment'));

  shutterBtn.addEventListener('click', () => {
    if (mediaStream && cameraVideo.videoWidth > 0) {
      processCapture(cameraVideo);
    }
  });

  flipCameraBtn.addEventListener('click', () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(next);
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleFileUpload(file);
    fileInput.value = '';
  });

  resultGalleryBtn.addEventListener('click', () => switchTab('gallery'));
  goScanBtn.addEventListener('click', () => switchTab('scan'));

  targetChip.addEventListener('click', () => { targetModal.hidden = false; });
  closeTargetModal.addEventListener('click', () => { targetModal.hidden = true; });
  targetModal.addEventListener('click', (e) => {
    if (e.target === targetModal) targetModal.hidden = true;
  });

  closeLightbox.addEventListener('click', closeLightboxModal);
  lightboxModal.addEventListener('click', (e) => {
    if (e.target === lightboxModal) closeLightboxModal();
  });

  lightboxDelete.addEventListener('click', async () => {
    if (!activeLightboxItem) return;
    await window.PorkStorage.deletePork(activeLightboxItem.id);
    galleryItems = galleryItems.filter((item) => item.id !== activeLightboxItem.id);
    closeLightboxModal();
    renderGallery();
  });

  // Pre-launch 3-step disclaimer gate
  const porkGate = document.getElementById('porkGate');
  const porkGateCard = document.getElementById('porkGateCard');
  const porkGateSub = document.getElementById('porkGateSub');
  const porkGateBtn = document.getElementById('porkGateBtn');
  const porkGateCounter = document.getElementById('porkGateCounter');
  const gateDots = document.querySelectorAll('.gate-dot');

  const GATE_STEPS = [
    {
      btn: 'u sure?',
      sub: 'You are about to enter an unrestricted John Pork scanning zone. Confirm 3 times to proceed.',
      counter: 'Confirmation 1 of 3',
      urgent: false
    },
    {
      btn: 'u rlly sure?',
      sub: 'Serious warning: once the extreme John Pork-ing starts, there is no going back.',
      counter: 'Confirmation 2 of 3',
      urgent: false
    },
    {
      btn: 'last chance to run!',
      sub: 'Final warning. Tap below to accept extreme John Pork-ing and enter PorkScan.',
      counter: 'Confirmation 3 of 3',
      urgent: true
    }
  ];

  let gateStep = 0;

  if (porkGate && porkGateBtn) {
    porkGateBtn.addEventListener('click', () => {
      gateStep += 1;

      if (gateStep >= GATE_STEPS.length) {
        porkGate.classList.add('leaving');
        if (navigator.vibrate) navigator.vibrate([25, 25, 45]);
        setTimeout(() => {
          porkGate.hidden = true;
        }, 280);
        return;
      }

      const step = GATE_STEPS[gateStep];
      porkGateBtn.textContent = step.btn;
      porkGateSub.textContent = step.sub;
      porkGateCounter.textContent = step.counter;
      porkGateBtn.classList.toggle('urgent', step.urgent);

      gateDots.forEach((dot, idx) => {
        dot.classList.toggle('done', idx < gateStep);
        dot.classList.toggle('active', idx === gateStep);
      });

      porkGateCard.classList.remove('shake');
      void porkGateCard.offsetWidth;
      porkGateCard.classList.add('shake');
      if (navigator.vibrate) navigator.vibrate(35);
    });
  }

  // Boot
  async function boot() {
    try {
      galleryItems = await window.PorkStorage.getAllPorks();
      renderGallery();
    } catch (err) {
      console.error('Failed to load gallery:', err);
    }

    await window.PorkScanner.init(referenceImg, (_mode, label) => {
      engineStatus.textContent = label;
    });
  }

  window.addEventListener('DOMContentLoaded', boot);
})();

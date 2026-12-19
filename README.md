# PorkScan — John Pork Scanner & Pork Gallery

A mobile-friendly web app where you scan pictures of John Pork with your camera (or photo upload), earn **25 points** per confirmed scan, and collect every **exact photo you took** in your **Pork Gallery**.

## Features

- **Live Camera & Photo Upload**: Scan using your phone's rear or front camera, or pick/snap a photo directly.
- **In-Browser John Pork Detection**: Uses TensorFlow.js MobileNet v2 semantic embeddings matched against `johnpork.jpeg`, with a pure-JavaScript visual fallback when offline.
- **Exact Photo Persistence**: Saves each exact captured photo locally in IndexedDB so your Pork Gallery persists across reloads.
- **Points & Counter**: Awards `+25 pts` per scan and shows your total **Porks Scanned** count right above the images in the Pork Gallery tab.

## Running Locally

Serve the folder over HTTP/HTTPS (for example, `python3 -m http.server 8000` or GitHub Pages). Live camera access on mobile browsers requires HTTPS.

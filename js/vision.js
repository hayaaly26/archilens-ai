/*
 * ArchiLens AI — vision.js
 * Computer vision for the camera / photo:
 *   • homography()  — perspective transform that maps the real floor (metres) onto the image,
 *                     so furniture can be drawn in correct perspective (the "AR" effect)
 *   • analyzeScene()— reads the image: brightness, warm/cool tone, visual clutter (Sobel edges)
 *                     and the main colour palette (k-means clustering)
 *   • drawSampleRoom() — a built-in demo room for when no camera is available
 */
(function (root) {
  'use strict';
  const A = (root.A = root.A || {});

  // ------------------------------------------------------------------ homography
  /** Solve the linear system M·x = b with Gaussian elimination (partial pivoting) */
  function solve(M, b) {
    const n = b.length;
    const a = M.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      [a[c], a[p]] = [a[p], a[c]];
      if (Math.abs(a[c][c]) < 1e-12) return null;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = a[r][c] / a[c][c];
        for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
      }
    }
    return a.map((row, i) => row[n] / row[i]);
  }
  A.solve = solve;

  /**
   * 3×3 homography H that maps src points → dst points (4 pairs).
   * Returns a function (u, v) → {x, y}, or null if the shape is degenerate.
   */
  A.homography = function (src, dst) {
    const M = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [u, v] = src[i], [x, y] = dst[i];
      M.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
      M.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    const h = solve(M, b);
    if (!h) return null;
    const f = (u, v) => {
      const w = h[6] * u + h[7] * v + 1;
      return { x: (h[0] * u + h[1] * v + h[2]) / w, y: (h[3] * u + h[4] * v + h[5]) / w };
    };
    f.h = h;
    return f;
  };

  // ------------------------------------------------------------------ scene analysis
  /** k-means clustering of colours → [{rgb:[r,g,b], pct}] sorted by size */
  A.kmeans = function (pixels, k, iters) {
    k = k || 5; iters = iters || 10;
    const n = pixels.length;
    if (!n) return [];
    // k-means++ style spread: start from evenly spaced samples sorted by brightness
    const sorted = pixels.slice().sort((p, q) => (p[0] + p[1] + p[2]) - (q[0] + q[1] + q[2]));
    let cents = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * n)].slice());
    const assign = new Int32Array(n);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) {
        let best = 0, bd = Infinity;
        for (let c = 0; c < k; c++) {
          const d = (pixels[i][0] - cents[c][0]) ** 2 + (pixels[i][1] - cents[c][1]) ** 2 + (pixels[i][2] - cents[c][2]) ** 2;
          if (d < bd) { bd = d; best = c; }
        }
        assign[i] = best;
      }
      const sum = cents.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { const s = sum[assign[i]]; s[0] += pixels[i][0]; s[1] += pixels[i][1]; s[2] += pixels[i][2]; s[3]++; }
      cents = cents.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
    }
    const counts = new Array(k).fill(0);
    for (let i = 0; i < n; i++) counts[assign[i]]++;
    return cents.map((c, j) => ({ rgb: c.map(Math.round), pct: counts[j] / n })).filter(c => c.pct > 0).sort((a, b) => b.pct - a.pct);
  };

  const work = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  /** Analyse any drawable (video / image / canvas). Returns brightness, warmth, clutter (0–1) and palette */
  A.analyzeScene = function (source, sw, sh) {
    const W = 96, H = Math.max(24, Math.round((96 * sh) / sw));
    work.width = W; work.height = H;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const lum = new Float32Array(W * H);
    const pixels = [];
    let lsum = 0, warm = 0;
    for (let i = 0; i < W * H; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      lum[i] = l; lsum += l; warm += (r - b) / 255;
      if (i % 2 === 0) pixels.push([r, g, b]);
    }
    // Sobel edge detection → share of "busy" pixels
    let edges = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = (yy, xx) => lum[yy * W + xx];
      const gx = -p(y - 1, x - 1) - 2 * p(y, x - 1) - p(y + 1, x - 1) + p(y - 1, x + 1) + 2 * p(y, x + 1) + p(y + 1, x + 1);
      const gy = -p(y - 1, x - 1) - 2 * p(y - 1, x) - p(y - 1, x + 1) + p(y + 1, x - 1) + 2 * p(y + 1, x) + p(y + 1, x + 1);
      if (Math.hypot(gx, gy) > 0.35) edges++;
    }
    const brightness = lsum / (W * H);
    return {
      brightness: Math.min(1, brightness * 1.25),            // a photo of a normally lit room ≈ 0.4–0.6 raw
      warmth: Math.max(0, Math.min(1, 0.5 + (warm / (W * H)) * 3)), // 0 cool … 1 warm
      clutter: Math.min(1, (edges / ((W - 2) * (H - 2))) * 4),
      palette: A.kmeans(pixels, 5, 8)
    };
  };

  // ------------------------------------------------------------------ demo room (no camera needed)
  /** Draws an empty room photo-style. Returns the floor corners [TL, TR, BR, BL] (far-left, far-right, near-right, near-left) */
  A.drawSampleRoom = function (ctx, W, H) {
    const vx = W * 0.5, horizon = H * 0.46;
    const fl = [[W * 0.2, H * 0.6], [W * 0.8, H * 0.6]];
    // ceiling & walls
    let g = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    g.addColorStop(0, '#d9d4cb'); g.addColorStop(1, '#ebe6dd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e6e0d5'; // back wall
    ctx.fillRect(fl[0][0], H * 0.12, fl[1][0] - fl[0][0], fl[0][1] - H * 0.12);
    ctx.fillStyle = '#d6cfc3'; // left wall
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(fl[0][0], H * 0.12); ctx.lineTo(fl[0][0], fl[0][1]); ctx.lineTo(0, H * 0.9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ddd6ca'; // right wall
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(fl[1][0], H * 0.12); ctx.lineTo(fl[1][0], fl[1][1]); ctx.lineTo(W, H * 0.9); ctx.closePath(); ctx.fill();
    // window on back wall with daylight
    const wx = W * 0.56, wy = H * 0.2, ww = W * 0.17, wh = H * 0.27;
    g = ctx.createLinearGradient(wx, wy, wx, wy + wh); g.addColorStop(0, '#cfe6f7'); g.addColorStop(1, '#f4fbff');
    ctx.fillStyle = '#c8c0b2'; ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
    ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = '#c8c0b2'; ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh); ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
    // door on left wall
    ctx.fillStyle = '#b79b7d';
    ctx.beginPath(); ctx.moveTo(W * 0.06, H * 0.38); ctx.lineTo(W * 0.14, H * 0.33); ctx.lineTo(W * 0.14, H * 0.66); ctx.lineTo(W * 0.06, H * 0.76); ctx.closePath(); ctx.fill();
    // floor with planks (fills the whole lower part of the photo)
    g = ctx.createLinearGradient(0, fl[0][1], 0, H);
    g.addColorStop(0, '#b89a78'); g.addColorStop(1, '#a3825f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(fl[0][0], fl[0][1]); ctx.lineTo(fl[1][0], fl[1][1]); ctx.lineTo(W, H * 0.9); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.lineTo(0, H * 0.9); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(80,55,35,0.18)'; ctx.lineWidth = 1.2;
    for (let i = -10; i <= 10; i++) { ctx.beginPath(); ctx.moveTo(vx + i * W * 0.03, fl[0][1]); ctx.lineTo(vx + i * W * 0.13, H); ctx.stroke(); }
    // sunlight patch from window
    ctx.fillStyle = 'rgba(255,248,220,0.28)';
    ctx.beginPath(); ctx.moveTo(W * 0.55, H * 0.62); ctx.lineTo(W * 0.7, H * 0.62); ctx.lineTo(W * 0.82, H * 0.8); ctx.lineTo(W * 0.6, H * 0.8); ctx.closePath(); ctx.fill();
    ctx.restore();
    // skirting
    ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, H * 0.9); ctx.lineTo(fl[0][0], fl[0][1]); ctx.lineTo(fl[1][0], fl[1][1]); ctx.lineTo(W, H * 0.9); ctx.stroke();
    void horizon;
    // floor corners that lie on the wall/floor lines and inside the picture
    const t = 0.85, lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const nl = lerp(fl[0], [0, H * 0.9]), nr = lerp(fl[1], [W, H * 0.9]);
    return [fl[0], fl[1], nr, nl].map(p => ({ x: p[0], y: p[1] }));
  };
})(typeof window !== 'undefined' ? window : globalThis);

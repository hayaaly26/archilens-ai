/*
 * ArchiLens AI — render.js
 * Draws the design onto the camera image in perspective ("AR preview") and the top-down floor plan.
 */
(function (root) {
  'use strict';
  const A = (root.A = root.A || {});

  function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(c, f) { const [r, g, b] = hex(c); return `rgb(${Math.round(Math.min(255, r * f))},${Math.round(Math.min(255, g * f))},${Math.round(Math.min(255, b * f))})`; }
  A.shade = shade;

  /** Map a point inside an item's footprint (local a,b ∈ 0–1) to floor coordinates, honouring rotation */
  function local(p, a, b) {
    switch (p.rot) {
      case 180: return [p.x + (1 - a) * p.w, p.y + (1 - b) * p.d];
      case 90: return [p.x + b * p.w, p.y + (1 - a) * p.d];
      case 270: return [p.x + (1 - b) * p.w, p.y + a * p.d];
      default: return [p.x + a * p.w, p.y + b * p.d];
    }
  }

  /**
   * AR preview.
   * @param ctx    canvas context already showing the camera frame / photo
   * @param H      homography (u,v in metres → image px)
   * @param room   {W, L}
   * @param items  laid-out furniture
   * @param style  A.STYLES entry
   * @param o      { walls, floor, grid, furniture, quad:[TL,TR,BR,BL], cw, ch, selected }
   */
  A.renderAR = function (ctx, H, room, items, style, o) {
    const P = style.palette;
    const q = o.quad;
    ctx.save();
    // --- repaint walls (keeps the light and shadows of the photo; changes only colour)
    if (o.walls) {
      const edgeY = (a, b, x) => a.y + ((b.y - a.y) * (x - a.x)) / ((b.x - a.x) || 1e-6);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(o.cw, 0);
      ctx.lineTo(o.cw, Math.min(o.ch, edgeY(q[1], q[2], o.cw)));
      ctx.lineTo(q[1].x, q[1].y); ctx.lineTo(q[0].x, q[0].y);
      ctx.lineTo(0, Math.min(o.ch, edgeY(q[0], q[3], 0)));
      ctx.closePath();
      ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = 0.55; ctx.fillStyle = P.wall; ctx.fill();
      ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.35; ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // --- new floor finish
    const floorPath = () => { ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); };
    if (o.floor) {
      floorPath();
      ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = 0.6; ctx.fillStyle = P.floor; ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // --- metre grid + outline (shows the AI's understanding of the floor)
    if (o.grid) {
      ctx.strokeStyle = 'rgba(20,184,166,0.55)'; ctx.lineWidth = 1;
      for (let u = 1; u < room.W; u++) line(ctx, H(u, 0), H(u, room.L));
      for (let v = 1; v < room.L; v++) line(ctx, H(0, v), H(room.W, v));
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#14b8a6'; floorPath(); ctx.stroke();
    }
    if (!o.furniture) { ctx.restore(); return; }

    // --- furniture as perspective boxes
    const scaleAt = (u, v) => { const a = H(u - 0.25, v), b = H(u + 0.25, v); return Math.hypot(b.x - a.x, b.y - a.y) / 0.5; };
    const faces = [];
    items.forEach((p, idx) => {
      const it = A.ITEMS[p.key];
      // soft contact shadow
      const c = H(p.x + p.w / 2, p.y + p.d / 2), s = scaleAt(p.x + p.w / 2, p.y + p.d / 2);
      if (!it.flat) faces.push({ depth: -1e9, shadow: { x: c.x, y: c.y, rx: (p.w * s) / 1.6, ry: (p.d * s) / 3.2 } });
      it.parts.forEach(([a0, b0, a1, b1, z0, z1, ck]) => {
        const base = [local(p, a0, b0), local(p, a1, b0), local(p, a1, b1), local(p, a0, b1)];
        const img = base.map(([u, v]) => { const pt = H(u, v), sc = scaleAt(u, v); return { b: { x: pt.x, y: pt.y - z0 * sc }, t: { x: pt.x, y: pt.y - z1 * sc } }; });
        const depth = Math.max(...img.map(m => m.b.y)) + (it.flat ? -1e6 : 0);
        faces.push({ depth, img, color: P[ck] || P.main, sel: o.selected === idx, glow: ck === 'light', blob: ck === 'plant' });
      });
    });
    faces.sort((a, b) => a.depth - b.depth);
    for (const f of faces) {
      if (f.shadow) {
        const g = ctx.createRadialGradient(f.shadow.x, f.shadow.y, 0, f.shadow.x, f.shadow.y, Math.max(f.shadow.rx, 1));
        g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.shadow.x, f.shadow.y, Math.max(f.shadow.rx, 1), Math.max(f.shadow.ry, 1), 0, 0, 7); ctx.fill();
        continue;
      }
      const m = f.img;
      if (f.blob) { // foliage: a soft rounded bush instead of a box
        const xs = m.flatMap(c => [c.b.x, c.t.x]), ys = m.flatMap(c => [c.b.y, c.t.y]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const rx = Math.max(2, (Math.max(...xs) - Math.min(...xs)) / 2), ry = Math.max(2, (Math.max(...ys) - Math.min(...ys)) / 2);
        const g = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.35, 1, cx, cy, Math.max(rx, ry));
        g.addColorStop(0, shade(f.color, 1.35)); g.addColorStop(1, shade(f.color, 0.7));
        ctx.fillStyle = g;
        for (const [dx, dy, k] of [[0, 0.15, 1], [-0.45, -0.1, 0.65], [0.45, -0.05, 0.65], [0, -0.45, 0.6]]) {
          ctx.beginPath(); ctx.ellipse(cx + dx * rx, cy + dy * ry, rx * k, ry * k * 0.85, 0, 0, 7); ctx.fill();
        }
        continue;
      }
      // side faces, far ones first
      const sides = [0, 1, 2, 3].map(i => ({ i, j: (i + 1) % 4, y: (m[i].b.y + m[(i + 1) % 4].b.y) / 2 })).sort((a, b) => a.y - b.y);
      for (const s of sides) {
        const a = m[s.i], b = m[s.j];
        const dx = b.b.x - a.b.x;
        ctx.fillStyle = shade(f.color, 0.68 + 0.18 * Math.abs(dx) / (Math.hypot(dx, b.b.y - a.b.y) || 1));
        ctx.beginPath(); ctx.moveTo(a.b.x, a.b.y); ctx.lineTo(b.b.x, b.b.y); ctx.lineTo(b.t.x, b.t.y); ctx.lineTo(a.t.x, a.t.y); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = shade(f.color, f.glow ? 1.15 : 1.08);
      if (f.glow) { ctx.shadowColor = 'rgba(255,220,140,0.9)'; ctx.shadowBlur = 18; }
      ctx.beginPath(); m.forEach((c, i) => (i ? ctx.lineTo(c.t.x, c.t.y) : ctx.moveTo(c.t.x, c.t.y))); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      if (f.sel) { ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    ctx.restore();
  };
  function line(ctx, a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }

  /** Top-down floor plan. Returns the transform so the app can convert mouse ↔ metres */
  A.renderPlan = function (canvas, room, items, style, selected, issues) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth || 360, chh = canvas.clientHeight || 300;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pad = 30, s = Math.min((cw - pad * 2) / room.W, (chh - pad * 2 - 14) / room.L);
    const ox = (cw - room.W * s) / 2, oy = pad;
    const X = u => ox + u * s, Y = v => oy + (room.L - v) * s; // far wall at the top
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
    ctx.clearRect(0, 0, cw, chh);
    ctx.fillStyle = style.palette.floor; ctx.globalAlpha = 0.35; ctx.fillRect(X(0), Y(room.L), room.W * s, room.L * s); ctx.globalAlpha = 1;
    ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
    for (let u = 1; u < room.W; u++) { ctx.beginPath(); ctx.moveTo(X(u), Y(0)); ctx.lineTo(X(u), Y(room.L)); ctx.stroke(); }
    for (let v = 1; v < room.L; v++) { ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(room.W), Y(v)); ctx.stroke(); }
    ctx.strokeStyle = css('--ink'); ctx.lineWidth = 4; ctx.strokeRect(X(0), Y(room.L), room.W * s, room.L * s);
    ctx.fillStyle = css('--muted'); ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${room.W} m`, X(room.W / 2), Y(room.L) - 10);
    ctx.save(); ctx.translate(X(0) - 12, Y(room.L / 2)); ctx.rotate(-Math.PI / 2); ctx.fillText(`${room.L} m`, 0, 0); ctx.restore();
    ctx.fillText('📷 camera side', X(room.W / 2), Y(0) + 20);
    const order = items.map((p, i) => i).sort((a, b) => (A.ITEMS[items[b].key].flat ? 1 : 0) - (A.ITEMS[items[a].key].flat ? 1 : 0));
    for (const i of order) {
      const p = items[i], it = A.ITEMS[p.key];
      const x = X(p.x), y = Y(p.y + p.d), w = p.w * s, h = p.d * s;
      ctx.fillStyle = it.flat ? style.palette.rug : style.palette[it.parts[0][6]] || style.palette.main;
      ctx.globalAlpha = it.flat ? 0.5 : 0.9;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 4) : ctx.rect(x, y, w, h); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = selected === i ? '#f59e0b' : issues && issues.has(i) ? '#ef4444' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = selected === i || (issues && issues.has(i)) ? 3 : 1; ctx.stroke();
      if (Math.min(w, h) > 16) { ctx.font = `${Math.min(18, Math.min(w, h) * 0.6)}px system-ui`; ctx.fillText(it.icon, x + w / 2, y + h / 2 + 6); }
    }
    return { X, Y, s, ox, oy, toMetres: (px, py) => ({ u: (px - ox) / s, v: room.L - (py - oy) / s }) };
  };
})(typeof window !== 'undefined' ? window : globalThis);

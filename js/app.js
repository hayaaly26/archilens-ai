/*
 * ArchiLens AI — app.js
 * Connects everything: description → layout → camera/photo → AR preview → AI verdict.
 */
(function () {
  'use strict';
  const A = window.A;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rs = n => 'Rs ' + Math.round(n).toLocaleString('en-US');

  // ------------------------------------------------------------------ state
  let room = 'living', style = 'modern', W = 3.7, L = 4.6, budget = null;
  let enabled = A.ROOMS.living.items.map(i => i[0]);
  let layout = { items: [], skipped: [] };
  let scene = null, advice = null;
  let selected = -1;
  let source = 'demo', live = false, stream = null, showBefore = false;
  let quad = [{ x: 0.22, y: 0.52 }, { x: 0.78, y: 0.52 }, { x: 0.97, y: 0.95 }, { x: 0.03, y: 0.95 }]; // normalised TL,TR,BR,BL
  const view = $('#view'), vctx = view.getContext('2d');
  const bg = document.createElement('canvas'), bctx = bg.getContext('2d');
  const video = $('#video');

  const EXAMPLES = [
    'Scandinavian bedroom 3.5m by 4m with a desk and plants, no wardrobe',
    'Desi traditional drawing room 14 x 18 ft, budget 6 lakh',
    'Boho rooftop terrace 200 sq ft with loungers and lots of plants',
    'Industrial home office 10x10 with a bookshelf and armchair',
    'Minimalist kitchen 3 x 4 metres with an island'
  ];

  function toast(msg, ms) {
    const t = $('#toast'); t.innerHTML = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms || 3200);
  }

  // ------------------------------------------------------------------ core pipeline
  function relayout() {
    layout = A.autoLayout(room, W, L, enabled);
    selected = -1;
    if (layout.skipped.length) toast(`⚠️ Too big for this area: ${esc(layout.skipped.join(', '))}`);
    update();
  }
  function update() {
    advice = A.advise({ W, L, items: layout.items, skipped: layout.skipped, styleKey: style, scene, budget });
    renderVerdict(); renderPlan(); renderSwatches(); renderScene(); draw();
  }

  // ------------------------------------------------------------------ viewer
  function homography() {
    const q = quad.map(p => [p.x * view.width, p.y * view.height]);
    return A.homography([[0, L], [W, L], [W, 0], [0, 0]], q);
  }
  function draw() {
    if (live && video.readyState >= 2) vctx.drawImage(video, 0, 0, view.width, view.height);
    else vctx.drawImage(bg, 0, 0, view.width, view.height);
    if (showBefore) return;
    const H = homography();
    if (H) {
      A.renderAR(vctx, H, { W, L }, layout.items, A.STYLES[style], {
        walls: $('#tWalls').checked, floor: $('#tFloor').checked, grid: $('#tGrid').checked, furniture: $('#tFurn').checked,
        quad: quad.map(p => ({ x: p.x * view.width, y: p.y * view.height })), cw: view.width, ch: view.height, selected
      });
    }
    // corner handles
    const r = Math.max(9, view.width / 70);
    quad.forEach((p, i) => {
      const x = p.x * view.width, y = p.y * view.height;
      vctx.beginPath(); vctx.arc(x, y, r, 0, 7);
      vctx.fillStyle = i === dragCorner ? '#f59e0b' : '#22c55e'; vctx.fill();
      vctx.lineWidth = 3; vctx.strokeStyle = '#fff'; vctx.stroke();
    });
  }
  function setCanvasSize(w, h) {
    const s = Math.min(1, 1100 / w);
    view.width = Math.round(w * s); view.height = Math.round(h * s);
  }
  function analyse(src, w, h) {
    try { scene = A.analyzeScene(src, w, h); } catch (e) { scene = null; }
  }

  function loadDemo() {
    stopCamera();
    source = 'demo';
    bg.width = 960; bg.height = 720;
    const fl = A.drawSampleRoom(bctx, 960, 720);
    quad = fl.map(p => ({ x: p.x / 960, y: p.y / 720 }));
    setCanvasSize(960, 720);
    analyse(bg, 960, 720);
    setSrcButtons();
    update();
  }

  function loadPhoto(file) {
    if (!file || !/^image\//.test(file.type)) { toast('Please choose an image file (JPG or PNG).'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      stopCamera();
      const s = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      bg.width = Math.round(img.naturalWidth * s); bg.height = Math.round(img.naturalHeight * s);
      bctx.drawImage(img, 0, 0, bg.width, bg.height);
      URL.revokeObjectURL(url);
      source = 'photo';
      if (quad[0].y < 0.4 || quad[2].y > 1) resetQuad();
      setCanvasSize(bg.width, bg.height);
      analyse(bg, bg.width, bg.height);
      setSrcButtons();
      update();
      toast('📐 Photo loaded. Drag the 4 green corners onto the floor corners for the best result.', 4500);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Sorry, that image could not be opened.'); };
    img.src = url;
  }
  function resetQuad() { quad = [{ x: 0.22, y: 0.52 }, { x: 0.78, y: 0.52 }, { x: 0.97, y: 0.95 }, { x: 0.03, y: 0.95 }]; }
  const DEMO_QUAD = (() => { const c = document.createElement('canvas'); c.width = 960; c.height = 720; return A.drawSampleRoom(c.getContext('2d'), 960, 720).map(p => ({ x: p.x / 960, y: p.y / 720 })); })();

  async function startCamera() {
    if (live) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('📷 Camera isn’t available in this browser view. Open the deployed website on your phone (it needs https), or use <b>Upload photo</b>.', 6000); return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      video.srcObject = stream;
      await video.play();
      setCanvasSize(video.videoWidth || 1280, video.videoHeight || 720);
      if (source === 'demo') resetQuad();
      live = true; source = 'camera';
      setSrcButtons();
      toast('📷 Point the camera at your area and drag the green corners onto the floor.', 4500);
      lastScan = 0;
      requestAnimationFrame(loop);
    } catch (e) {
      const why = e && e.name === 'NotAllowedError' ? 'permission was refused' : e && e.name === 'NotFoundError' ? 'no camera was found' : 'it is blocked here';
      toast(`📷 Couldn’t open the camera (${why}). Use <b>Upload photo</b> instead. On the deployed site, allow camera access.`, 6000);
    }
  }
  function stopCamera() {
    live = false;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    video.srcObject = null;
  }
  function freeze() {
    if (!live) return;
    bg.width = view.width; bg.height = view.height;
    bctx.drawImage(video, 0, 0, bg.width, bg.height);
    stopCamera();
    source = 'photo';
    analyse(bg, bg.width, bg.height);
    setSrcButtons(); update();
    toast('⏸ Frozen: you can now fine-tune the floor corners and the plan.');
  }
  let lastScan = 0;
  function loop(t) {
    if (!live) return;
    if (t - lastScan > 1500 && video.readyState >= 2) {
      lastScan = t;
      analyse(video, video.videoWidth, video.videoHeight);
      advice = A.advise({ W, L, items: layout.items, skipped: layout.skipped, styleKey: style, scene, budget });
      renderVerdict(); renderScene();
    }
    draw();
    requestAnimationFrame(loop);
  }
  function setSrcButtons() {
    $('#camBtn').classList.toggle('on', source === 'camera');
    $('#demoBtn').classList.toggle('on', source === 'demo');
    document.querySelector('label[for="fileIn"]').classList.toggle('on', source === 'photo');
    $('#freezeBtn').classList.toggle('hidden', !live);
    $('#liveBadge').classList.toggle('hidden', !live);
  }

  // drag floor corners
  let dragCorner = -1;
  function canvasPos(e) {
    const r = view.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * view.width, y: ((e.clientY - r.top) / r.height) * view.height, k: view.width / r.width };
  }
  view.addEventListener('pointerdown', e => {
    const p = canvasPos(e);
    let best = -1, bd = 36 * p.k;
    quad.forEach((q, i) => { const d = Math.hypot(q.x * view.width - p.x, q.y * view.height - p.y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { dragCorner = best; view.setPointerCapture(e.pointerId); draw(); }
  });
  view.addEventListener('pointermove', e => {
    if (dragCorner < 0) return;
    const p = canvasPos(e);
    quad[dragCorner] = { x: clamp(p.x / view.width, 0, 1), y: clamp(p.y / view.height, 0, 1) };
    if (!live) draw();
  });
  const endCorner = () => {
    if (dragCorner < 0) return;
    dragCorner = -1; draw();
    const area = Math.abs(quad.reduce((s, p, i) => { const q = quad[(i + 1) % 4]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
    if (area < 0.01) toast('The floor shape is too small to draw on. Spread the green corners out, or press ↺ Reset floor corners.', 4500);
  };
  view.addEventListener('pointerup', endCorner);
  view.addEventListener('pointercancel', endCorner);

  // ------------------------------------------------------------------ floor plan
  let planT = null, dragItem = null;
  function overlapSet() {
    const s = new Set(), it = layout.items;
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) {
      if (A.ITEMS[it[i].key].flat || A.ITEMS[it[j].key].flat) continue;
      const a = it[i], b = it[j];
      if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.08 && Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y) > 0.08) { s.add(i); s.add(j); }
    }
    return s;
  }
  function renderPlan() {
    planT = A.renderPlan($('#plan'), { W, L }, layout.items, A.STYLES[style], selected, overlapSet());
    $('#rotBtn').disabled = $('#delBtn').disabled = selected < 0;
  }
  const plan = $('#plan');
  function planPos(e) { const r = plan.getBoundingClientRect(); return planT.toMetres(e.clientX - r.left, e.clientY - r.top); }
  plan.addEventListener('pointerdown', e => {
    if (!planT) return;
    const m = planPos(e);
    const hit = layout.items.map((p, i) => i).filter(i => { const p = layout.items[i]; return m.u >= p.x && m.u <= p.x + p.w && m.v >= p.y && m.v <= p.y + p.d; })
      .sort((a, b) => (A.ITEMS[layout.items[a].key].flat ? 1 : 0) - (A.ITEMS[layout.items[b].key].flat ? 1 : 0))[0];
    selected = hit == null ? -1 : hit;
    if (selected >= 0) { const p = layout.items[selected]; dragItem = { du: m.u - p.x, dv: m.v - p.y }; plan.setPointerCapture(e.pointerId); }
    renderPlan(); draw();
  });
  plan.addEventListener('pointermove', e => {
    if (!dragItem || selected < 0) return;
    const m = planPos(e), p = layout.items[selected];
    p.x = clamp(m.u - dragItem.du, 0, W - p.w); p.y = clamp(m.v - dragItem.dv, 0, L - p.d);
    renderPlan(); if (!live) draw();
  });
  const endItem = () => { if (dragItem) { dragItem = null; update(); } };
  plan.addEventListener('pointerup', endItem);
  plan.addEventListener('pointercancel', endItem);
  $('#rotBtn').addEventListener('click', () => {
    const p = layout.items[selected]; if (!p) return;
    p.rot = (p.rot + 90) % 360; [p.w, p.d] = [p.d, p.w];
    p.x = clamp(p.x, 0, Math.max(0, W - p.w)); p.y = clamp(p.y, 0, Math.max(0, L - p.d));
    update();
  });
  $('#delBtn').addEventListener('click', () => {
    if (selected < 0) return;
    const p = layout.items.splice(selected, 1)[0]; selected = -1;
    toast(`Removed ${A.ITEMS[p.key].icon} ${A.ITEMS[p.key].name}`); update();
  });
  $('#resetFloorBtn').addEventListener('click', () => {
    quad = source === 'demo' ? DEMO_QUAD.map(p => ({ ...p })) : (resetQuad(), quad);
    draw(); toast('↺ Floor corners reset. Drag them onto the floor corners in your picture.');
  });
  $('#autoBtn').addEventListener('click', () => { relayout(); toast('↺ Furniture re-arranged automatically.'); });

  // ------------------------------------------------------------------ panels
  function ring(score, tone) {
    const r = 52, c = 2 * Math.PI * r, col = tone === 'good' ? 'var(--good)' : tone === 'warn' ? 'var(--warn)' : 'var(--bad)';
    return `<svg class="ring" viewBox="0 0 128 128"><circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--soft)" stroke-width="12"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(score / 100) * c} ${c}" transform="rotate(-90 64 64)"/>
      <text x="64" y="66" text-anchor="middle" font-size="34" font-weight="800" fill="var(--ink)">${score}</text>
      <text x="64" y="88" text-anchor="middle" font-size="11" fill="var(--muted)">/ 100 match</text></svg>`;
  }
  const scoreColor = s => (s >= 75 ? 'var(--good)' : s >= 55 ? 'var(--warn)' : 'var(--bad)');
  function renderVerdict() {
    const a = advice, S = A.STYLES[style];
    const ranking = A.rankStyles({ W, L, items: layout.items, skipped: layout.skipped, scene, budget });
    const li = arr => arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Nothing here.</p>';
    $('#verdictCard').innerHTML = `
      <div class="vtop">${ring(a.score, a.verdict.tone)}
        <div><span class="vlabel ${a.verdict.tone}">${a.verdict.icon} ${a.verdict.label}</span>
          <div class="vtitle">${esc(a.verdict.text)}</div>
          <div class="vmeta">${A.ROOMS[room].icon} ${A.ROOMS[room].name} · ${W} × ${L} m (${a.area.toFixed(1)} m²) · ${layout.items.length} items · est. ${rs(a.cost)}${scene ? ' · analysed from your ' + (source === 'camera' ? 'live camera' : source === 'demo' ? 'demo room' : 'photo') : ''}</div></div></div>
      <div class="factors">${a.factors.map(f => `<div class="factor"><div class="fh"><span>${f.name}</span><span style="color:${scoreColor(f.score)}">${Math.round(f.score)}</span></div><div class="fb"><i style="width:${f.score}%;background:${scoreColor(f.score)}"></i></div><p>${esc(f.detail)}</p></div>`).join('')}</div>
      <div class="lists"><div><h3>👍 Why it works</h3>${li(a.pros)}</div><div><h3>👎 Concerns</h3>${li(a.cons)}</div><div><h3>💡 Suggestions</h3>${li(a.tips)}</div></div>
      <div class="rank"><h3>🏆 Best styles for this area</h3>${ranking.map(r => `<div class="rank-row ${r.key === style ? 'cur' : ''}"><span>${esc(A.STYLES[r.key].name)}</span><div class="fb"><i style="width:${r.score}%"></i></div><span>${r.score}</span>${r.key === style ? '<span class="muted small">current</span>' : `<button data-style="${r.key}">Try it</button>`}</div>`).join('')}</div>`;
    void S;
  }
  function renderScene() {
    if (!scene) { $('#scene').innerHTML = '<p class="muted small">Open the camera, upload a photo or use the demo room.</p>'; return; }
    const pal = scene.palette.map(c => `<i style="width:${(c.pct * 100).toFixed(1)}%;background:rgb(${c.rgb.join(',')})" title="${Math.round(c.pct * 100)}%"></i>`).join('');
    const tone = scene.warmth > 0.6 ? 'Warm 🔥' : scene.warmth < 0.35 ? 'Cool ❄️' : 'Neutral';
    $('#scene').innerHTML = `<div class="palette" aria-label="Main colours found by k-means">${pal}</div>
      <div class="meters"><div>Brightness<b>${Math.round(scene.brightness * 100)}%</b></div><div>Colour tone<b>${tone}</b></div><div>Busyness<b>${Math.round(scene.clutter * 100)}%</b></div></div>
      <p class="muted small" style="margin:0">Main colours found with k-means clustering (5 clusters). Busyness = share of edges found by the Sobel filter.${live ? ' Updating live every 1.5 s.' : ''}</p>`;
  }
  function renderSwatches() {
    const P = A.STYLES[style].palette;
    $('#swatches').innerHTML = ['wall', 'floor', 'main', 'accent', 'wood', 'rug'].map(k => `<i style="background:${P[k]}" title="${k}"></i>`).join('') + `<span>${esc(A.STYLES[style].desc)}</span>`;
  }
  function renderItems() {
    const keys = Array.from(new Set(A.ROOMS[room].items.map(i => i[0]).concat(enabled, ['plant', 'lamp', 'rug', 'bookshelf'])));
    $('#items').innerHTML = keys.map(k => `<label class="${enabled.includes(k) ? 'on' : ''}"><input type="checkbox" data-item="${k}" ${enabled.includes(k) ? 'checked' : ''}/>${A.ITEMS[k].icon} ${A.ITEMS[k].name}</label>`).join('');
  }
  function fillFields() {
    $('#roomSel').value = room; $('#styleSel').value = style;
    $('#wIn').value = W; $('#lIn').value = L; $('#bIn').value = budget || '';
    renderItems();
  }

  // ------------------------------------------------------------------ understanding the description
  function understand(silent) {
    const text = $('#desc').value;
    const u = A.understand(text);
    if (u.room && u.room !== room) room = u.room;
    if (u.style) style = u.style;
    if (u.W) { W = u.W; L = u.L; }
    budget = u.budget || null; // a new description starts a new budget
    const base = A.ROOMS[room].items.map(i => i[0]).filter(k => !u.avoid.includes(k));
    enabled = base.concat(u.want.filter(k => !base.includes(k)));
    try { localStorage.setItem('archilens.desc', text); } catch (e) { /* ignore */ }
    $('#understood').innerHTML = u.found.length ? u.found.map(([k, v]) => `<span><b>${k}</b>${esc(v)}</span>`).join('') : '<span>I couldn’t find details, so I’m using the current settings. Try adding a size like “12 x 15 ft” and a style like “modern”.</span>';
    fillFields();
    relayout();
    if (!silent) toast(`✨ Designed a ${A.STYLES[style].name.toLowerCase()} ${A.ROOMS[room].name.toLowerCase()}: score ${advice.score}/100`);
  }

  // ------------------------------------------------------------------ events
  $('#roomSel').innerHTML = Object.keys(A.ROOMS).map(k => `<option value="${k}">${A.ROOMS[k].icon} ${A.ROOMS[k].name}</option>`).join('');
  $('#styleSel').innerHTML = Object.keys(A.STYLES).map(k => `<option value="${k}">${A.STYLES[k].name}</option>`).join('');
  $('#examples').innerHTML = EXAMPLES.map(x => `<button type="button" data-ex="${esc(x)}">${esc(x)}</button>`).join('');
  $('#understandBtn').addEventListener('click', () => understand());
  $('#desc').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) understand(); });
  $('#roomSel').addEventListener('change', e => { room = e.target.value; enabled = A.ROOMS[room].items.map(i => i[0]); renderItems(); relayout(); });
  $('#styleSel').addEventListener('change', e => { style = e.target.value; update(); });
  $('#wIn').addEventListener('change', e => { W = clamp(parseFloat(e.target.value) || W, 1.5, 30); e.target.value = W; relayout(); });
  $('#lIn').addEventListener('change', e => { L = clamp(parseFloat(e.target.value) || L, 1.5, 30); e.target.value = L; relayout(); });
  $('#bIn').addEventListener('change', e => { const v = parseFloat(e.target.value); budget = v > 0 ? v : null; update(); });
  $('#items').addEventListener('change', e => {
    const k = e.target.dataset.item; if (!k) return;
    if (e.target.checked) { if (!enabled.includes(k)) enabled.push(k); } else enabled = enabled.filter(x => x !== k);
    renderItems(); relayout();
  });
  document.addEventListener('click', e => {
    const ex = e.target.closest('[data-ex]'); if (ex) { $('#desc').value = ex.dataset.ex; understand(); return; }
    const st = e.target.closest('[data-style]'); if (st) { style = st.dataset.style; $('#styleSel').value = style; update(); toast(`🎨 Switched to ${A.STYLES[style].name}`); }
  });
  ['#tFurn', '#tWalls', '#tFloor', '#tGrid'].forEach(s => $(s).addEventListener('change', () => { if (!live) draw(); }));
  $('#camBtn').addEventListener('click', startCamera);
  $('#demoBtn').addEventListener('click', loadDemo);
  $('#freezeBtn').addEventListener('click', freeze);
  $('#fileIn').addEventListener('change', e => { loadPhoto(e.target.files[0]); e.target.value = ''; });
  const cmp = $('#compareBtn');
  const before = v => { showBefore = v; if (!live) draw(); };
  cmp.addEventListener('pointerdown', e => { e.preventDefault(); before(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => cmp.addEventListener(ev, () => before(false)));
  const stage = $('#stage');
  stage.addEventListener('dragover', e => e.preventDefault());
  stage.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) loadPhoto(e.dataTransfer.files[0]); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderPlan, 150); });

  // ------------------------------------------------------------------ boot
  try { const d = localStorage.getItem('archilens.desc'); if (d) $('#desc').value = d; } catch (e) { /* ignore */ }
  bg.width = 960; bg.height = 720;
  const fl = A.drawSampleRoom(bctx, 960, 720);
  quad = fl.map(p => ({ x: p.x / 960, y: p.y / 720 }));
  setCanvasSize(960, 720);
  analyse(bg, 960, 720);
  understand(true);
})();

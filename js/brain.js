/*
 * ArchiLens AI — brain.js
 *  1. understand()  : natural-language parser — reads your description (room, style, size, budget, furniture)
 *  2. autoLayout()  : rule-based space planner — places real-size furniture in the area
 *  3. advise()      : design advisor — scores how well a style suits this space and explains why
 */
(function (root) {
  'use strict';
  const A = (root.A = root.A || {});
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------------ 1. language understanding
  const ROOM_WORDS = {
    living: ['living', 'lounge', 'drawing room', 'tv lounge', 'sitting', 'family room', 'hall'],
    bedroom: ['bedroom', 'bed room', 'master room', 'guest room', 'sleep'],
    kitchen: ['kitchen', 'cooking', 'pantry'],
    dining: ['dining', 'dinner'],
    office: ['office', 'study', 'work space', 'workspace', 'workroom'],
    garden: ['garden', 'lawn', 'terrace', 'roof', 'balcony', 'backyard', 'patio', 'courtyard', 'outdoor']
  };
  const STYLE_WORDS = {
    modern: ['modern', 'contemporary', 'sleek'],
    minimalist: ['minimal', 'minimalist', 'simple', 'clean', 'less is more'],
    scandinavian: ['scandinavian', 'scandi', 'nordic', 'cosy', 'cozy', 'hygge'],
    industrial: ['industrial', 'loft', 'brick', 'urban', 'raw'],
    bohemian: ['bohemian', 'boho', 'colourful', 'colorful', 'eclectic', 'vibrant'],
    traditional: ['traditional', 'desi', 'classic', 'royal', 'mughal', 'heritage', 'carved'],
    japandi: ['japandi', 'japanese', 'zen', 'calm', 'wabi']
  };
  const ITEM_WORDS = {
    sofa: ['sofa', 'couch', 'settee'], armchair: ['armchair', 'arm chair', 'accent chair', 'recliner'],
    coffee: ['coffee table', 'centre table', 'center table', 'tea table'], tv: ['tv', 'television', 'led', 'tv unit', 'media'],
    rug: ['rug', 'carpet', 'mat'], plant: ['plant', 'plants', 'greenery', 'indoor plant'], lamp: ['lamp', 'floor lamp', 'lighting'],
    bookshelf: ['bookshelf', 'bookcase', 'books', 'shelf', 'shelves'], bed: ['bed', 'king bed', 'queen bed'],
    sidetable: ['side table', 'bedside', 'nightstand'], wardrobe: ['wardrobe', 'almari', 'cupboard', 'closet'],
    desk: ['desk', 'study table', 'work table', 'computer table'], chair: ['chair', 'chairs', 'office chair'],
    dining: ['dining table', 'dinner table'], sideboard: ['sideboard', 'buffet', 'console'],
    counter: ['counter', 'cabinets', 'kitchen counter'], island: ['island'], fridge: ['fridge', 'refrigerator'],
    lounger: ['lounger', 'sun bed', 'deck chair'], outtable: ['outdoor table', 'garden table', 'umbrella'], planter: ['planter', 'flower bed', 'flowers']
  };
  const has = (t, w) => new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(t);
  const FT = 0.3048;

  A.understand = function (raw) {
    const t = ' ' + String(raw || '').toLowerCase().replace(/[’']/g, "'") + ' ';
    const out = { found: [] };

    // room type
    for (const r in ROOM_WORDS) if (ROOM_WORDS[r].some(w => has(t, w))) { out.room = r; out.found.push(['Room', A.ROOMS[r].name]); break; }
    // style
    for (const s in STYLE_WORDS) if (STYLE_WORDS[s].some(w => has(t, w))) { out.style = s; out.found.push(['Style', A.STYLES[s].name]); break; }

    // dimensions: "12 x 15 ft", "4m by 5m", "12' x 14'"
    const unitRe = "(feet|foot|ft|metres?|meters?|mtr|m|')?(?![a-wyz])";
    const dm = t.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + unitRe + '\\s*(?:x|×|by|\\*)\\s*(\\d+(?:\\.\\d+)?)\\s*' + unitRe));
    if (dm) {
      let a = parseFloat(dm[1]), b = parseFloat(dm[3]);
      const unit = dm[4] || dm[2];
      const metres = unit ? /^m/.test(unit) : Math.max(a, b) <= 8;
      if (!metres) { a *= FT; b *= FT; }
      out.W = round1(clamp(a, 1.5, 30)); out.L = round1(clamp(b, 1.5, 30));
      out.found.push(['Size', `${out.W} × ${out.L} m` + (metres ? '' : ` (from ${dm[1]} × ${dm[3]} ft)`)]);
    } else {
      // area: "200 sq ft", "20 m2", "5 marla"
      const am = t.match(/(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|sqft|square\s*feet|square\s*foot|sq\.?\s*m|m2|m²|square\s*met\w*|marla)/);
      if (am) {
        let area = parseFloat(am[1]);
        if (/ft|feet|foot/.test(am[2])) area *= FT * FT;
        if (/marla/.test(am[2])) area *= 225 * FT * FT; // 1 marla ≈ 225 sq ft
        area = clamp(area, 3, 600);
        out.W = round1(Math.sqrt(area / 1.25)); out.L = round1(area / out.W);
        out.found.push(['Area', `${Math.round(area)} m² → about ${out.W} × ${out.L} m`]);
      }
    }

    // budget: "budget 5 lakh", "rs 300,000", "200k"
    const bm = t.match(/(?:budget|rs\.?|pkr|rupees)[^\d]{0,15}(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|k|thousand|million|crore)?/) || t.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|crore)/);
    if (bm) {
      let v = parseFloat(bm[1].replace(/,/g, ''));
      const mult = { lakh: 1e5, lac: 1e5, k: 1e3, thousand: 1e3, million: 1e6, crore: 1e7 }[bm[2]] || 1;
      v *= mult;
      if (v >= 1000) { out.budget = Math.round(v); out.found.push(['Budget', 'Rs ' + out.budget.toLocaleString('en-US')]); }
    }

    // furniture wanted / not wanted
    const want = [], avoid = [];
    for (const k in ITEM_WORDS) {
      for (const w of ITEM_WORDS[k]) {
        if (!has(t, w)) continue;
        if (new RegExp('(no|without|remove|skip|not)\\s+(a\\s+|an\\s+|the\\s+|any\\s+)?' + w).test(t)) { if (!avoid.includes(k)) avoid.push(k); }
        else if (!want.includes(k)) want.push(k);
        break;
      }
    }
    // "dining table" also contains "table"/"chair" — keep it simple: dining implies chairs
    if (want.includes('dining') && !want.includes('chair')) want.push('chair');
    out.want = want.filter(k => !avoid.includes(k)); out.avoid = avoid;
    if (out.want.length) out.found.push(['Wants', out.want.map(k => A.ITEMS[k].name).join(', ')]);
    if (avoid.length) out.found.push(['Without', avoid.map(k => A.ITEMS[k].name).join(', ')]);
    return out;
  };
  function round1(v) { return Math.round(v * 10) / 10; }

  // ------------------------------------------------------------------ 2. space planner
  /**
   * Places furniture on a W × L floor (metres). u = left→right, v = near(camera)→far.
   * Returns { items: [{key, x, y, w, d, rot}], skipped: [names] }
   */
  A.autoLayout = function (roomKey, W, L, enabled) {
    const plan = A.ROOMS[roomKey].items.filter(([k]) => !enabled || enabled.includes(k));
    // extra items the user asked for that the room template doesn't have
    if (enabled) enabled.forEach(k => { if (!plan.some(p => p[0] === k)) plan.push([k, extraSpot(k)]); });
    const placed = [], skipped = [];
    const find = k => placed.find(p => p.key === k);
    const put = (key, x, y, rot, wOver, dOver) => {
      const it = A.ITEMS[key];
      let w = wOver || it.w, d = dOver || it.d;
      const swap = rot === 90 || rot === 270;
      const fw = swap ? d : w, fd = swap ? w : d;
      if (fw > W - 0.1 || fd > L - 0.1) { skipped.push(it.name); return null; }
      const p = { key, x: clamp(x, 0.05, W - fw - 0.05), y: clamp(y, 0.05, L - fd - 0.05), w: fw, d: fd, rot, iw: w, id: d };
      placed.push(p); return p;
    };
    for (const [key, spot] of plan) {
      const it = A.ITEMS[key];
      let w = it.w, d = it.d;
      if (key === 'rug') { w = Math.min(2.4, W * 0.6); d = Math.min(1.7, L * 0.45); }
      if (key === 'counter') w = Math.min(W - (plan.some(p => p[0] === 'fridge') ? 1.05 : 0.2), 3.4);
      const [where, ref] = spot.split(':');
      const R = ref && find(ref);
      switch (where) {
        case 'far': put(key, key === 'counter' && plan.some(p => p[0] === 'fridge') ? 0.05 : (W - w) / 2, L - d, 0, w, d); break;
        case 'near-center': put(key, (W - w) / 2, Math.max(0.2, Math.min(L * 0.22, L - d - 2.6)), 180, w, d); break;
        case 'center': {
          let y = (L - d) / 2;
          const sofa = find('sofa');
          if (key === 'coffee' && sofa) y = sofa.y + sofa.d + 0.45;
          if (key === 'rug' && sofa) y = sofa.y + sofa.d * 0.4;
          put(key, (W - w) / 2, y, 0, w, d); break;
        }
        case 'left': put(key, 0, (L - w) / 2, 270, w, d); break;
        case 'right': put(key, W - d, (L - w) / 2 + (find('armchair') && key === 'bookshelf' ? 0.6 : 0), 90, w, d); break;
        case 'far-left': put(key, 0.1, L - d - 0.05, 0, w, d); break;
        case 'far-right': put(key, W - w - 0.1, L - d - 0.05, 0, w, d); break;
        case 'near-left': put(key, 0.15, 0.15, 180, w, d); break;
        case 'near-right': put(key, W - w - 0.15, 0.3, 180, w, d); break;
        case 'far-left-of': if (R) put(key, R.x - w - 0.05, L - d - 0.05, 0, w, d); break;
        case 'far-right-of': if (R) put(key, R.x + R.w + 0.05, L - d - 0.05, 0, w, d); break;
        case 'front-of': if (R) put(key, R.x + R.w / 2 - w / 2, R.y - d + 0.15, 180, w, d); break;
        case 'around': if (R) {
          const n = R.w > 1.5 ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const cx = R.x + ((i + 0.5) / n) * R.w - w / 2;
            put(key, cx, R.y - d + 0.2, 180, w, d); // near side, facing table
            put(key, cx, R.y + R.d - 0.2, 0, w, d); // far side
          }
          break;
        }
        default: put(key, (W - w) / 2, (L - d) / 2, 0, w, d);
      }
    }
    return { items: placed, skipped };
  };
  function extraSpot(k) {
    return { sofa: 'near-center', tv: 'far', bed: 'far', desk: 'far', wardrobe: 'right', bookshelf: 'left', plant: 'far-right', lamp: 'far-left', armchair: 'left', rug: 'center', dining: 'center', chair: 'near-right', sideboard: 'far', coffee: 'center' }[k] || 'center';
  }

  // ------------------------------------------------------------------ 3. design advisor
  A.estimateCost = (items, styleKey) => Math.round(items.reduce((s, p) => s + A.ITEMS[p.key].cost, 0) * A.STYLES[styleKey].costX / 1000) * 1000;

  function overlaps(items) {
    let n = 0;
    const solid = items.filter(p => !A.ITEMS[p.key].flat);
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
      if (ox > 0.08 && oy > 0.08) n++;
    }
    return n;
  }

  /**
   * Scores a design for this space.
   * ctx: { W, L, items, skipped, styleKey, scene: {brightness, warmth, clutter} | null, budget }
   */
  A.advise = function (ctx) {
    const S = A.STYLES[ctx.styleKey], area = ctx.W * ctx.L;
    const solid = ctx.items.filter(p => !A.ITEMS[p.key].flat);
    const footprint = solid.reduce((s, p) => s + p.w * p.d, 0);
    const ratio = footprint / area;
    const ov = overlaps(ctx.items);
    const cost = A.estimateCost(ctx.items, ctx.styleKey);
    const f = [];
    const pros = [], cons = [], tips = [];

    // Space fit
    let space = ratio <= 0.35 ? 100 : ratio <= 0.55 ? 100 - ((ratio - 0.35) / 0.2) * 60 : 25;
    if (ratio < 0.1) space = 75;
    space -= ctx.skipped.length * 20 + ov * 12;
    space = clamp(space, 5, 100);
    f.push({ key: 'space', name: 'Space fit', score: space, w: 0.25, detail: `Furniture covers ${Math.round(ratio * 100)}% of the ${area.toFixed(1)} m² floor (ideal 20–35%).` });
    if (space >= 80) pros.push(`Good balance of furniture and open space (${Math.round(ratio * 100)}% covered), so it's easy to walk around.`);
    else if (ratio > 0.45) { cons.push(`The area will feel crowded: furniture covers ${Math.round(ratio * 100)}% of the floor.`); const big = solid.slice().sort((a, b) => b.w * b.d - a.w * a.d)[0]; if (big) tips.push(`Remove or downsize the ${A.ITEMS[big.key].name.toLowerCase()} to free ${(big.w * big.d).toFixed(1)} m².`); }
    if (ratio < 0.1) cons.push('The design is very sparse for this area. It may feel empty.');
    if (ctx.skipped.length) cons.push(`Doesn't fit in this area: ${ctx.skipped.join(', ')}.`);
    if (ov) { cons.push(`${ov} piece${ov > 1 ? 's' : ''} of furniture overlap. Drag them apart in the floor plan.`); }

    // Style vs size
    const size = area >= S.minArea ? 100 : clamp(100 - (S.minArea - area) * 9, 15, 100);
    f.push({ key: 'size', name: 'Style suits the size', score: size, w: 0.2, detail: `${S.name} works best from about ${S.minArea} m²; this area is ${area.toFixed(1)} m².` });
    if (size >= 90) pros.push(`${S.name} suits a ${area.toFixed(0)} m² space well.`);
    else cons.push(`${S.name} usually needs at least ${S.minArea} m², so this ${area.toFixed(1)} m² area may feel heavy.`);

    // Scene-based factors (only when we analysed a photo / camera view)
    const sc = ctx.scene;
    if (sc) {
      const light = sc.brightness >= S.light ? 100 : clamp(100 - (S.light - sc.brightness) * 170, 10, 100);
      f.push({ key: 'light', name: 'Lighting match', score: light, w: 0.2, detail: `Measured brightness ${Math.round(sc.brightness * 100)}%; ${S.name} looks best above ${Math.round(S.light * 100)}%.` });
      if (light >= 85) pros.push(`The space has enough light (${Math.round(sc.brightness * 100)}%) for ${S.name}.`);
      else { cons.push(`The area looks dim (${Math.round(sc.brightness * 100)}% brightness) for a ${S.name.toLowerCase()} design.`); tips.push('Add warm ceiling and floor lamps, use lighter curtains, or choose a style that suits dimmer rooms (Industrial, Traditional).'); }

      const harmony = clamp(100 - Math.abs(sc.warmth - S.warm) * 75, 20, 100);
      f.push({ key: 'color', name: 'Colour harmony', score: harmony, w: 0.15, detail: `Existing colours are ${sc.warmth > 0.6 ? 'warm' : sc.warmth < 0.35 ? 'cool' : 'neutral'}; ${S.name} is ${S.warm > 0.6 ? 'warm' : S.warm < 0.35 ? 'cool' : 'neutral'}.` });
      if (harmony >= 80) pros.push('Its colour palette matches the existing tones of the space.');
      else { cons.push('Its colours clash with the current tones of the space.'); tips.push(`Repaint the walls ${S.palette.wall} (shown in the preview) so the new palette blends in.`); }

      const clutter = sc.clutter <= S.clutterTolerance ? 100 : clamp(100 - (sc.clutter - S.clutterTolerance) * 160, 15, 100);
      f.push({ key: 'clutter', name: 'Visual calm', score: clutter, w: 0.1, detail: `Visual busyness ${Math.round(sc.clutter * 100)}%; ${S.name} tolerates up to ${Math.round(S.clutterTolerance * 100)}%.` });
      if (clutter < 70) { cons.push(`The area looks busy (${Math.round(sc.clutter * 100)}% detail), and ${S.name} needs calm, empty surfaces.`); tips.push('Declutter first, or pick Bohemian or Industrial, which hide a busy background.'); }
    }

    // Budget
    if (ctx.budget) {
      const r = cost / ctx.budget;
      const b = r <= 1 ? 100 : r <= 1.3 ? 60 : 25;
      f.push({ key: 'budget', name: 'Budget', score: b, w: 0.1, detail: `Estimated Rs ${cost.toLocaleString('en-US')} vs your Rs ${ctx.budget.toLocaleString('en-US')}.` });
      if (r <= 1) pros.push(`Fits your budget: about Rs ${cost.toLocaleString('en-US')} (${Math.round(r * 100)}% of it).`);
      else { cons.push(`About ${Math.round((r - 1) * 100)}% over budget (estimate Rs ${cost.toLocaleString('en-US')}).`); tips.push('Try Bohemian or Minimalist (cheaper styles), or remove an expensive item.'); }
    }

    const wsum = f.reduce((s, x) => s + x.w, 0);
    const score = Math.round(f.reduce((s, x) => s + x.score * x.w, 0) / wsum);
    const weak = f.some(x => x.score < 60); // one serious problem blocks a full recommendation
    const verdict = score >= 75 && !weak ? { label: 'Recommended', icon: '✅', tone: 'good', text: `Yes, ${S.name} is a good choice for this area.` }
      : score >= 55 ? { label: 'Good, with changes', icon: '⚠️', tone: 'warn', text: `${S.name} can work here if you make a few changes.` }
        : { label: 'Not recommended', icon: '❌', tone: 'bad', text: `${S.name} is not a good match for this area as it is.` };
    if (!sc) tips.push('Scan the area with your camera or a photo so I can also check lighting, colours and clutter.');
    return { score, verdict, factors: f, pros, cons, tips, cost, ratio, area };
  };

  /** Score every style for the same space and return them best first */
  A.rankStyles = function (ctx) {
    return Object.keys(A.STYLES).map(k => ({ key: k, score: A.advise(Object.assign({}, ctx, { styleKey: k })).score })).sort((a, b) => b.score - a.score);
  };
})(typeof window !== 'undefined' ? window : globalThis);

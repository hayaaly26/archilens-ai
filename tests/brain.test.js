/* ArchiLens AI tests — run with:  node tests/brain.test.js */
require('../js/designs.js'); require('../js/brain.js'); require('../js/vision.js');
const A = globalThis.A;
let pass = 0, fail = 0;
const test = (n, f) => { try { f(); pass++; console.log('  \u2714 ' + n); } catch (e) { fail++; console.log('  \u2716 ' + n + '\n      ' + e.message); } };
const assert = (c, m) => { if (!c) throw new Error(m || 'failed'); };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.051);

console.log('\nArchiLens AI — tests\n');
test('understands room, style, size in feet and budget in lakh', () => {
  const u = A.understand('I want a modern living room 12 x 15 feet with a sofa, budget 5 lakh');
  assert(u.room === 'living' && u.style === 'modern' && near(u.W, 3.7) && near(u.L, 4.6) && u.budget === 500000, JSON.stringify(u));
});
test('understands metres, synonyms and "no" items', () => {
  const u = A.understand('scandi bedroom 3.5m by 4m with a desk, no wardrobe');
  assert(u.room === 'bedroom' && u.style === 'scandinavian' && u.W === 3.5 && u.L === 4 && u.want.includes('desk') && u.avoid.includes('wardrobe'));
});
test('understands area in sq ft and marla', () => {
  assert(near(A.understand('terrace 200 sq ft').W * A.understand('terrace 200 sq ft').L, 18.6, 0.6));
  const m = A.understand('5 marla plot'); assert(near(m.W * m.L, 104.5, 1.5));
});
test('layout keeps every item inside the room', () => {
  for (const r in A.ROOMS) {
    const l = A.autoLayout(r, 4, 5, A.ROOMS[r].items.map(i => i[0]));
    for (const p of l.items) assert(p.x >= 0 && p.y >= 0 && p.x + p.w <= 4.001 && p.y + p.d <= 5.001, r + ' ' + p.key);
  }
});
test('too-big furniture is skipped, not squeezed', () => {
  const l = A.autoLayout('bedroom', 1.6, 1.8, ['bed']);
  assert(l.skipped.includes('Bed') && !l.items.length);
});
test('crowded room scores worse than a well-sized one', () => {
  const items = A.ROOMS.living.items.map(i => i[0]);
  const small = A.autoLayout('living', 2.6, 3, items), big = A.autoLayout('living', 4.5, 5.5, items);
  const s = A.advise({ W: 2.6, L: 3, ...small, styleKey: 'modern', scene: null }).score;
  const b = A.advise({ W: 4.5, L: 5.5, ...big, styleKey: 'modern', scene: null }).score;
  assert(b > s, `big ${b} small ${s}`);
});
test('dim room penalises a style that needs light', () => {
  const l = A.autoLayout('living', 4, 5, null);
  const dim = { brightness: 0.2, warmth: 0.5, clutter: 0.2 };
  const sc = A.advise({ W: 4, L: 5, ...l, styleKey: 'scandinavian', scene: dim }).factors.find(f => f.key === 'light').score;
  const ind = A.advise({ W: 4, L: 5, ...l, styleKey: 'industrial', scene: dim }).factors.find(f => f.key === 'light').score;
  assert(ind > sc);
});
test('budget factor flags an over-budget design', () => {
  const l = A.autoLayout('living', 4, 5, null);
  const a = A.advise({ W: 4, L: 5, ...l, styleKey: 'traditional', scene: null, budget: 50000 });
  assert(a.factors.find(f => f.key === 'budget').score < 50 && a.cons.some(c => /budget/i.test(c)));
});
test('style ranking returns all styles, best first', () => {
  const l = A.autoLayout('living', 4, 5, null);
  const r = A.rankStyles({ W: 4, L: 5, ...l, scene: null });
  assert(r.length === Object.keys(A.STYLES).length && r.every((x, i) => !i || r[i - 1].score >= x.score));
});
test('homography maps the floor corners exactly', () => {
  const H = A.homography([[0, 5], [4, 5], [4, 0], [0, 0]], [[200, 400], [760, 400], [930, 700], [30, 700]]);
  const p = H(4, 0), q = H(0, 5);
  assert(near(p.x, 930, 1e-6) && near(p.y, 700, 1e-6) && near(q.x, 200, 1e-6) && near(q.y, 400, 1e-6));
  const mid = H(2, 2.5); assert(mid.y > 400 && mid.y < 700);
});
test('k-means finds two clear colour groups', () => {
  const px = []; for (let i = 0; i < 60; i++) px.push(i % 3 ? [250, 250, 250] : [10, 10, 200]);
  const k = A.kmeans(px, 2, 6);
  assert(k.length === 2 && near(k[0].pct, 2 / 3, 0.01) && k[0].rgb[0] > 240 && k[1].rgb[2] > 190);
});
console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

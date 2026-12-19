/*
 * ArchiLens AI — designs.js
 * Design knowledge: room types, furniture (real sizes in metres + rough cost), and styles.
 * Costs are rough estimates in PKR, for comparison only.
 */
(function (root) {
  'use strict';
  const A = (root.A = root.A || {});

  // Box parts: [x0, y0, x1, y1, z0, z1, colourKey] — x/y are 0–1 inside the footprint
  // (local y = 1 is the item's "back"), z is height in metres.
  A.ITEMS = {
    sofa:      { name: 'Sofa', icon: '🛋️', w: 2.1, d: 0.9, cost: 120000, parts: [[0, 0, 1, 0.8, 0, 0.42, 'main'], [0, 0.72, 1, 1, 0.42, 0.85, 'main'], [0, 0, 0.1, 1, 0.42, 0.62, 'main'], [0.9, 0, 1, 1, 0.42, 0.62, 'main']] },
    armchair:  { name: 'Armchair', icon: '💺', w: 0.85, d: 0.85, cost: 45000, parts: [[0, 0, 1, 0.8, 0, 0.42, 'accent'], [0, 0.7, 1, 1, 0.42, 0.9, 'accent']] },
    coffee:    { name: 'Coffee table', icon: '☕', w: 1.1, d: 0.6, cost: 25000, parts: [[0, 0, 1, 1, 0.36, 0.42, 'wood'], [0.04, 0.06, 0.12, 0.94, 0, 0.36, 'wood'], [0.88, 0.06, 0.96, 0.94, 0, 0.36, 'wood']] },
    tv:        { name: 'TV unit', icon: '📺', w: 1.8, d: 0.45, cost: 60000, parts: [[0, 0, 1, 1, 0, 0.5, 'wood'], [0.15, 0.55, 0.85, 0.7, 0.5, 1.25, 'dark']] },
    rug:       { name: 'Rug', icon: '🟫', w: 2.0, d: 1.4, cost: 20000, flat: true, parts: [[0, 0, 1, 1, 0, 0.015, 'rug']] },
    plant:     { name: 'Plant', icon: '🪴', w: 0.45, d: 0.45, cost: 5000, parts: [[0.2, 0.2, 0.8, 0.8, 0, 0.35, 'pot'], [0, 0, 1, 1, 0.35, 1.2, 'plant']] },
    lamp:      { name: 'Floor lamp', icon: '💡', w: 0.4, d: 0.4, cost: 12000, parts: [[0.4, 0.4, 0.6, 0.6, 0, 1.3, 'metal'], [0.05, 0.05, 0.95, 0.95, 1.3, 1.6, 'light']] },
    bookshelf: { name: 'Bookshelf', icon: '📚', w: 1.0, d: 0.35, cost: 35000, parts: [[0, 0, 1, 1, 0, 1.9, 'wood']] },
    bed:       { name: 'Bed', icon: '🛏️', w: 1.6, d: 2.1, cost: 110000, parts: [[0, 0, 1, 0.94, 0, 0.5, 'main'], [0, 0.94, 1, 1, 0, 1.1, 'wood'], [0.08, 0.72, 0.46, 0.9, 0.5, 0.62, 'light'], [0.54, 0.72, 0.92, 0.9, 0.5, 0.62, 'light']] },
    sidetable: { name: 'Side table', icon: '🗄️', w: 0.45, d: 0.4, cost: 10000, parts: [[0, 0, 1, 1, 0, 0.55, 'wood']] },
    wardrobe:  { name: 'Wardrobe', icon: '🚪', w: 1.8, d: 0.6, cost: 90000, parts: [[0, 0, 1, 1, 0, 2.1, 'wood']] },
    desk:      { name: 'Desk', icon: '🖥️', w: 1.4, d: 0.7, cost: 35000, parts: [[0, 0, 1, 1, 0.71, 0.75, 'wood'], [0, 0.1, 0.06, 0.9, 0, 0.71, 'metal'], [0.94, 0.1, 1, 0.9, 0, 0.71, 'metal'], [0.35, 0.7, 0.65, 0.78, 0.75, 1.1, 'dark']] },
    chair:     { name: 'Chair', icon: '🪑', w: 0.55, d: 0.55, cost: 15000, parts: [[0, 0, 1, 1, 0, 0.46, 'accent'], [0, 0.85, 1, 1, 0.46, 0.95, 'accent']] },
    dining:    { name: 'Dining table', icon: '🍽️', w: 1.8, d: 0.9, cost: 70000, parts: [[0, 0, 1, 1, 0.72, 0.76, 'wood'], [0.05, 0.08, 0.1, 0.92, 0, 0.72, 'wood'], [0.9, 0.08, 0.95, 0.92, 0, 0.72, 'wood']] },
    sideboard: { name: 'Sideboard', icon: '🗃️', w: 1.6, d: 0.45, cost: 50000, parts: [[0, 0, 1, 1, 0, 0.85, 'wood']] },
    counter:   { name: 'Kitchen counter', icon: '🍳', w: 2.8, d: 0.6, cost: 250000, parts: [[0, 0, 1, 1, 0, 0.88, 'main'], [0, 0, 1, 1, 0.88, 0.92, 'light'], [0, 0.6, 1, 1, 1.45, 2.1, 'main']] },
    island:    { name: 'Kitchen island', icon: '🧊', w: 1.5, d: 0.9, cost: 120000, parts: [[0, 0, 1, 1, 0, 0.88, 'accent'], [0, 0, 1, 1, 0.88, 0.93, 'light']] },
    fridge:    { name: 'Fridge', icon: '🧊', w: 0.75, d: 0.7, cost: 150000, parts: [[0, 0, 1, 1, 0, 1.8, 'metal']] },
    lounger:   { name: 'Garden lounger', icon: '🏖️', w: 0.7, d: 1.9, cost: 30000, parts: [[0, 0, 1, 1, 0.1, 0.35, 'main'], [0, 0.72, 1, 1, 0.35, 0.8, 'main']] },
    outtable:  { name: 'Outdoor table', icon: '⛱️', w: 1.2, d: 1.2, cost: 40000, parts: [[0, 0, 1, 1, 0.7, 0.74, 'wood'], [0.45, 0.45, 0.55, 0.55, 0, 0.7, 'metal'], [0.48, 0.48, 0.52, 0.52, 0.74, 2.2, 'metal'], [-0.4, -0.4, 1.4, 1.4, 2.2, 2.3, 'accent']] },
    planter:   { name: 'Planter box', icon: '🌿', w: 1.2, d: 0.5, cost: 15000, parts: [[0, 0, 1, 1, 0, 0.45, 'wood'], [0.03, 0.05, 0.97, 0.95, 0.45, 0.9, 'plant']] }
  };

  // Room types: default items and where they go ('far' wall = straight ahead, 'near' = camera side)
  A.ROOMS = {
    living:  { name: 'Living room', icon: '🛋️', items: [['rug', 'center'], ['sofa', 'near-center'], ['coffee', 'center'], ['tv', 'far'], ['armchair', 'left'], ['plant', 'far-right'], ['lamp', 'far-left'], ['bookshelf', 'right']] },
    bedroom: { name: 'Bedroom', icon: '🛏️', items: [['rug', 'center'], ['bed', 'far'], ['sidetable', 'far-left-of:bed'], ['sidetable', 'far-right-of:bed'], ['wardrobe', 'right'], ['desk', 'left'], ['plant', 'near-left']] },
    kitchen: { name: 'Kitchen', icon: '🍳', items: [['counter', 'far'], ['fridge', 'far-right'], ['island', 'center'], ['plant', 'near-left']] },
    dining:  { name: 'Dining room', icon: '🍽️', items: [['rug', 'center'], ['dining', 'center'], ['chair', 'around:dining'], ['sideboard', 'far'], ['plant', 'far-left'], ['lamp', 'far-right']] },
    office:  { name: 'Home office', icon: '💼', items: [['rug', 'center'], ['desk', 'far'], ['chair', 'front-of:desk'], ['bookshelf', 'left'], ['armchair', 'near-right'], ['plant', 'far-right'], ['lamp', 'far-left']] },
    garden:  { name: 'Garden / terrace', icon: '🌳', items: [['outtable', 'center'], ['lounger', 'left'], ['lounger', 'right'], ['planter', 'far'], ['plant', 'far-left'], ['plant', 'far-right']] }
  };

  // Styles: palette + what kind of space they suit (used by the advisor)
  // light: how much natural/ambient light the style needs (0–1)
  // minArea: m² below which the style tends to feel cramped
  // clutterTolerance: how well the style hides a busy room (0–1)
  // costX: cost multiplier
  A.STYLES = {
    modern:      { name: 'Modern', desc: 'Clean lines, neutral greys, a bold accent.', palette: { wall: '#e9eaec', floor: '#b9b2a6', main: '#5b6470', accent: '#2f6fed', wood: '#8a6a4f', dark: '#22252a', metal: '#9aa3ad', rug: '#c9ccd1', pot: '#f2f2f2', plant: '#3f8f4f', light: '#fff7dd' }, light: 0.55, minArea: 12, clutterTolerance: 0.4, costX: 1.1, warm: 0 },
    minimalist:  { name: 'Minimalist', desc: 'Less is more: white, light wood, open space.', palette: { wall: '#f7f6f3', floor: '#d9cbb5', main: '#e6e2db', accent: '#b9b2a6', wood: '#cbb08d', dark: '#3a3a3a', metal: '#c9c9c9', rug: '#efeae2', pot: '#ffffff', plant: '#5c9a5f', light: '#fffbe9' }, light: 0.6, minArea: 8, clutterTolerance: 0.15, costX: 0.9, warm: 0.2 },
    scandinavian:{ name: 'Scandinavian', desc: 'Bright, cosy, light woods and soft pastels.', palette: { wall: '#f4f1ec', floor: '#d6b98c', main: '#c8ccd0', accent: '#9fb8a8', wood: '#d2ad7c', dark: '#3d4247', metal: '#b5b5b5', rug: '#e8e3da', pot: '#f5f0e8', plant: '#4c9a5b', light: '#fff6d8' }, light: 0.7, minArea: 10, clutterTolerance: 0.3, costX: 1.0, warm: 0.4 },
    industrial:  { name: 'Industrial', desc: 'Raw brick, metal, leather and dark tones.', palette: { wall: '#8a7e74', floor: '#5f5a55', main: '#6b4a35', accent: '#c26a2e', wood: '#5a4232', dark: '#1d1d1d', metal: '#3c4043', rug: '#7a6f66', pot: '#2b2b2b', plant: '#3b7a46', light: '#ffd890' }, light: 0.3, minArea: 14, clutterTolerance: 0.6, costX: 1.15, warm: 0.6 },
    bohemian:    { name: 'Bohemian', desc: 'Colourful, layered, plants and patterns.', palette: { wall: '#efe0cc', floor: '#a9784f', main: '#c4553b', accent: '#e0a23b', wood: '#8b5a35', dark: '#3b2a22', metal: '#b08d57', rug: '#b5483d', pot: '#d98b5f', plant: '#2f8a46', light: '#ffe2a8' }, light: 0.45, minArea: 11, clutterTolerance: 0.85, costX: 0.85, warm: 0.9 },
    traditional: { name: 'Traditional (Desi)', desc: 'Rich wood, carved details, deep reds and gold.', palette: { wall: '#efe3cf', floor: '#7a5134', main: '#7d1f2a', accent: '#c9a227', wood: '#5b3a22', dark: '#2b1a12', metal: '#b8923a', rug: '#8c2633', pot: '#b07a3c', plant: '#3a7a44', light: '#ffe0a0' }, light: 0.4, minArea: 16, clutterTolerance: 0.7, costX: 1.3, warm: 1 },
    japandi:     { name: 'Japandi', desc: 'Japanese calm + Scandinavian warmth, low and natural.', palette: { wall: '#ece6dc', floor: '#bfa181', main: '#a89f91', accent: '#5f6b5a', wood: '#8f6b4a', dark: '#2e2b28', metal: '#6f6a64', rug: '#d8cfc1', pot: '#3f3a35', plant: '#5b7f4f', light: '#fff1d6' }, light: 0.55, minArea: 9, clutterTolerance: 0.2, costX: 1.05, warm: 0.5 }
  };
})(typeof window !== 'undefined' ? window : globalThis);

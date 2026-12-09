// Sceneries: colours, textures, barrier style, hazards and the scenery
// objects scattered around each circuit. The painters are in sprites.js.
//
// near: [min, max] distance of an object's edge from the road's edge.
export const SCENERY = {
  meadow: {
    ground: '#5aa83c', ground2: '#4b9631', groundTex: 'grass', blotch: ['#68b944', '#3f8a2c', '#79c24e'],
    verge: '#79b84e', vergeTex: 'grass', road: '#55585f', roadTex: 'asphalt', edge: '#f4f4f4', center: 'dash',
    kerb: ['#e53935', '#f7f7f7'], wall: 'tires', hazard: 'water',
    decor: [
      { type: 'tree', weight: 5, r: [34, 62] }, { type: 'bush', weight: 3, r: [14, 24] },
      { type: 'flowers', weight: 4, r: [14, 26], near: [40, 900], overlap: 0.5 }, { type: 'rock', weight: 1, r: [10, 20] },
      { type: 'hay', weight: 1, r: [14, 18], near: [70, 400] }, { type: 'pond', weight: 0.4, r: [80, 150], near: [140, 2000] },
    ],
    density: 1, ui: { page1: '#0e3b2c', page2: '#1f6b45', page3: '#8fd16a', accent: '#ffd23f' },
  },
  desert: {
    ground: '#e3c28a', ground2: '#d6b072', groundTex: 'sand', blotch: ['#edd09c', '#c99f63', '#f0d7a6'],
    verge: '#d9b67d', vergeTex: 'sand', road: '#6b5d52', roadTex: 'asphalt', edge: '#fff4d6', center: 'dash',
    kerb: ['#d9472b', '#fff4d6'], wall: 'stones', hazard: 'void',
    decor: [
      { type: 'cactus', weight: 4, r: [16, 28] }, { type: 'rock', weight: 4, r: [12, 34] },
      { type: 'dune', weight: 2, r: [90, 180], near: [120, 3000], overlap: 0.4 }, { type: 'skull', weight: 0.4, r: [10, 12] },
      { type: 'tumbleweed', weight: 1, r: [10, 16] },
    ],
    density: 0.7, ui: { page1: '#3b220e', page2: '#8a5a2b', page3: '#f0c27a', accent: '#ffb347' },
  },
  harbor: {
    ground: '#8d9197', ground2: '#7d8187', groundTex: 'concrete', blotch: ['#9aa0a6', '#73787e', '#6e6359'],
    verge: '#a2a6ab', vergeTex: 'concrete', road: '#3f4247', roadTex: 'asphalt', edge: '#ffd23f', center: 'dash',
    kerb: ['#ffd23f', '#2b2b2b'], wall: 'concrete', hazard: 'water',
    decor: [
      { type: 'container', weight: 4, r: [40, 60], near: [40, 800] }, { type: 'crate', weight: 3, r: [10, 16] },
      { type: 'bollard', weight: 2, r: [6, 8], near: [20, 120] }, { type: 'barrel', weight: 2, r: [8, 11] },
      { type: 'lamp', weight: 1.5, r: [8, 8], near: [10, 60] }, { type: 'pond', weight: 1, r: [150, 260], near: [130, 3000] },
    ],
    density: 0.9, ui: { page1: '#0c1f33', page2: '#21476b', page3: '#6fa8d8', accent: '#ffd23f' },
  },
  snow: {
    ground: '#eef4fb', ground2: '#dde8f4', groundTex: 'snow', blotch: ['#ffffff', '#d4e2f1', '#e6effa'],
    verge: '#f6f9fd', vergeTex: 'snow', road: '#9aa6b5', roadTex: 'packed', edge: '#ffffff', center: null,
    kerb: ['#2f6fd6', '#ffffff'], wall: 'snowbank', hazard: 'void',
    decor: [
      { type: 'pine', weight: 6, r: [26, 50] }, { type: 'snowman', weight: 0.6, r: [14, 16] },
      { type: 'rock', weight: 1, r: [12, 22] }, { type: 'iceblock', weight: 1, r: [14, 24] },
      { type: 'pond', weight: 0.5, r: [90, 160], near: [140, 2500] },
    ],
    density: 1.1, ui: { page1: '#10243d', page2: '#2f5d8c', page3: '#bfe3ff', accent: '#7fe7ff' },
  },
  forest: {
    ground: '#6b7a34', ground2: '#5c6a2b', groundTex: 'grass', blotch: ['#7d8a3c', '#8a6b2c', '#56632a'],
    verge: '#8a7550', vergeTex: 'dirt', road: '#8b6a45', roadTex: 'dirt', edge: null, center: null,
    kerb: ['#c0392b', '#f0e0c0'], wall: 'logs', hazard: 'void',
    decor: [
      { type: 'autumn', weight: 6, r: [34, 64] }, { type: 'pine', weight: 2, r: [26, 46] },
      { type: 'leaves', weight: 3, r: [16, 30], near: [10, 900], overlap: 0.5 }, { type: 'mushroom', weight: 1, r: [6, 10] },
      { type: 'log', weight: 1, r: [20, 30] }, { type: 'rock', weight: 1, r: [10, 18] },
    ],
    density: 1.25, ui: { page1: '#2b1608', page2: '#7a3b12', page3: '#f0a04b', accent: '#ffb347' },
  },
  city: {
    ground: '#2c2f3a', ground2: '#262833', groundTex: 'blocks', blotch: ['#343846', '#22242e', '#3a2f46'],
    verge: '#4a4e5c', vergeTex: 'concrete', road: '#24262d', roadTex: 'asphalt', edge: '#e9e9f0', center: 'dash',
    kerb: ['#ff2fa0', '#2ef2ff'], wall: 'concrete', hazard: 'void',
    decor: [
      { type: 'building', weight: 6, r: [60, 120], near: [30, 3000] }, { type: 'lamp', weight: 2.5, r: [8, 8], near: [8, 40] },
      { type: 'planter', weight: 1.5, r: [14, 20] }, { type: 'neon', weight: 1, r: [30, 50], near: [20, 300] },
    ],
    density: 0.9, ui: { page1: '#0a0618', page2: '#2b0f4a', page3: '#ff2fa0', accent: '#2ef2ff' },
  },
  volcano: {
    ground: '#3a302e', ground2: '#2c2423', groundTex: 'basalt', blotch: ['#4a3b37', '#251d1c', '#5a2a1c'],
    verge: '#4b3d38', vergeTex: 'gravel', road: '#2a2627', roadTex: 'asphalt', edge: '#ffb347', center: null,
    kerb: ['#ff5a1f', '#2a2627'], wall: 'stones', hazard: 'lava',
    decor: [
      { type: 'rock', weight: 5, r: [14, 40] }, { type: 'lavapool', weight: 1.5, r: [50, 110], near: [100, 2500] },
      { type: 'vent', weight: 1.2, r: [16, 22] }, { type: 'deadtree', weight: 1, r: [20, 32] },
    ],
    density: 0.8, ui: { page1: '#1a0703', page2: '#5c1606', page3: '#ff6a2a', accent: '#ffb347' },
  },
  beach: {
    ground: '#f2dfae', ground2: '#ead29a', groundTex: 'sand', blotch: ['#f7e8c0', '#e3c98d', '#fff1cf'],
    verge: '#efd9a2', vergeTex: 'sand', road: '#5d6066', roadTex: 'asphalt', edge: '#ffffff', center: 'dash',
    kerb: ['#1fb5c9', '#ffffff'], wall: 'fence', hazard: 'water',
    decor: [
      { type: 'palm', weight: 5, r: [36, 58] }, { type: 'umbrella', weight: 2, r: [20, 28], near: [40, 600] },
      { type: 'towel', weight: 1.5, r: [12, 16], near: [40, 600] }, { type: 'shell', weight: 2, r: [5, 8] },
      { type: 'pond', weight: 1.2, r: [160, 300], near: [150, 3000] }, { type: 'bush', weight: 1, r: [12, 20] },
    ],
    density: 0.9, ui: { page1: '#06303a', page2: '#0f7a8a', page3: '#7fe3e0', accent: '#ffd23f' },
  },
  workshop: {
    ground: '#b98a5a', ground2: '#a87a4d', groundTex: 'wood', blotch: ['#c4966a', '#9c6e44', '#d2a679'],
    verge: '#d8c7a5', vergeTex: 'paper', road: '#5a5f69', roadTex: 'felt', edge: '#ffffff', center: 'dash',
    kerb: ['#ffcc00', '#1e1e1e'], wall: 'blocks', hazard: 'void',
    decor: [
      { type: 'pencil', weight: 3, r: [50, 80] }, { type: 'dice', weight: 2, r: [16, 22] }, { type: 'nut', weight: 2, r: [8, 12] },
      { type: 'mug', weight: 1, r: [40, 50], near: [60, 2000] }, { type: 'ruler', weight: 1.5, r: [80, 120], near: [40, 2000] },
      { type: 'toyblock', weight: 2, r: [14, 20] }, { type: 'clip', weight: 1, r: [16, 22] },
    ],
    density: 0.8, ui: { page1: '#2a1a0c', page2: '#6b4423', page3: '#e0b07a', accent: '#ffcc00' },
  },
  moon: {
    ground: '#8e9099', ground2: '#7c7e87', groundTex: 'regolith', blotch: ['#9ea0a8', '#6c6e77', '#a8aab2'],
    verge: '#9a9ca4', vergeTex: 'regolith', road: '#4c4f58', roadTex: 'asphalt', edge: '#7ff7ff', center: null,
    kerb: ['#7ff7ff', '#2b2e38'], wall: 'pylons', hazard: 'void',
    decor: [
      { type: 'crater', weight: 6, r: [30, 110], near: [40, 3000], overlap: 0.6 }, { type: 'moonrock', weight: 3, r: [10, 26] },
      { type: 'dish', weight: 0.6, r: [28, 34], near: [80, 900] }, { type: 'flag', weight: 0.3, r: [12, 12] },
    ],
    density: 0.8, ui: { page1: '#05060d', page2: '#1b1f33', page3: '#8e9cc8', accent: '#7ff7ff' },
  },
  candy: {
    ground: '#ffc9e3', ground2: '#ffb8da', groundTex: 'sprinkles', blotch: ['#ffd9ec', '#f7a8cf', '#ffe3f2'],
    verge: '#fff0f7', vergeTex: 'sprinkles', road: '#8a5ab8', roadTex: 'candy', edge: '#ffffff', center: 'dash',
    kerb: ['#ff3b6b', '#ffffff'], wall: 'canes', hazard: 'void',
    decor: [
      { type: 'lollipop', weight: 4, r: [18, 30] }, { type: 'gumdrop', weight: 4, r: [10, 18] },
      { type: 'donut', weight: 2, r: [20, 30] }, { type: 'chocpool', weight: 0.8, r: [70, 130], near: [120, 2000] },
      { type: 'cupcake', weight: 1.5, r: [22, 28] },
    ],
    density: 1, ui: { page1: '#3a0b2c', page2: '#8a1f6b', page3: '#ffb8da', accent: '#ffe14d' },
  },
  stadium: {
    ground: '#3f9a3a', ground2: '#378a33', groundTex: 'stripes', blotch: ['#4aa844', '#327c2e', '#55b04e'],
    verge: '#9aa0a6', vergeTex: 'gravel', road: '#44474e', roadTex: 'asphalt', edge: '#ffffff', center: null,
    kerb: ['#e53935', '#f7f7f7'], wall: 'tires', hazard: 'void',
    decor: [
      { type: 'grandstand', weight: 3, r: [90, 140], near: [60, 260] }, { type: 'tree', weight: 3, r: [30, 50], near: [150, 3000] },
      { type: 'tires', weight: 2, r: [12, 18], near: [10, 80] }, { type: 'lamp', weight: 1, r: [8, 8], near: [20, 120] },
      { type: 'banner', weight: 1.5, r: [40, 60], near: [20, 90] },
    ],
    density: 1, ui: { page1: '#1b0d2e', page2: '#4b1d6b', page3: '#ff7a59', accent: '#ffd23f' },
  },
};

// Lighting by time of day: an overlay colour and how dark it gets.
export const LIGHTING = {
  day: { tint: null, dark: 0, vignette: 0.28 },
  sunset: { tint: 'rgba(255,120,40,0.16)', dark: 0.12, vignette: 0.42, ambient: 'rgba(60,20,60,1)' },
  dusk: { tint: 'rgba(80,110,200,0.14)', dark: 0.3, vignette: 0.45, ambient: 'rgba(20,30,70,1)' },
  night: { tint: 'rgba(40,40,120,0.1)', dark: 0.62, vignette: 0.5, ambient: 'rgba(6,8,28,1)' },
};

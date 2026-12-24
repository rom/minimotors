// The twelve circuits. Each one is a turtle description (see track.js),
// a scenery (see scenery.js), surface grip, hazards and its music style.
//
// grip:   lateral grip on the road (1 = dry asphalt)
// off:    { grip, drag } on the verge next to the road
// light:  'day' | 'sunset' | 'night' | 'dusk'
// weather: null | 'rain' | 'snow' | 'dust' | 'embers' | 'leaves' | 'stars' | 'sparkles'
import { N_ } from './i18n.js';

export const TRACKS = [
  {
    id: 'meadow', name: N_('Meadow Mile'), scenery: 'meadow', light: 'day', weather: 'petals', music: 'sunny',
    blurb: N_('Rolling green fields and a friendly first circuit.'),
    width: 160, grip: 1, off: { grip: 0.75, drag: 0.9 }, rotate: 0,
    poly: [[0, 0, 3], [9, 0, 2.5], [12, -2.5, 2.5], [21, -2.5, 3], [21, 8, 2.5], [15, 8, 2], [12, 12, 2], [2, 12, 3]],
    features: [{ type: 'boost', at: 0.08, lat: 0 }, { type: 'puddle', at: 0.62, lat: -0.4 }],
  },
  {
    id: 'dunes', name: N_('Dune Rush'), scenery: 'desert', light: 'day', weather: 'dust', music: 'desert',
    blurb: N_('Hot sand slows you down. Fly over the dune jump.'),
    width: 150, grip: 0.92, off: { grip: 0.55, drag: 1.6 }, rotate: -8,
    ramps: [0.47],
    poly: [[0, 0, 3], [18, 0, 2.5], [23, 5, 2.5], [15, 8.5, 2], [23, 12.5, 2], [14, 16, 2.5], [3, 16, 3], [-1, 10.5, 2.5], [6, 7, 2], [-1, 4, 2]],
    features: [{ type: 'sand', at: 0.63, lat: 0.5, r: 60 }, { type: 'sand', at: 0.78, lat: -0.5, r: 60 }, { type: 'boost', at: 0.93, lat: 0 }],
  },
  {
    id: 'harbor', name: N_('Harbor Run'), scenery: 'harbor', light: 'dusk', weather: 'rain', music: 'harbor',
    blurb: N_('Wet quays and open water. Stay out of the harbour basin!'),
    width: 150, grip: 0.86, off: { grip: 0.7, drag: 1.0 }, rotate: 0,
    drops: [[0.12, 0.27, 'R'], [0.6, 0.72, 'L']],
    poly: [[0, 0, 2.2], [24, 0, 2.2], [24, 6.5, 2.2], [17, 6.5, 2], [17, 13, 2.2], [7, 13, 2.2], [7, 6.5, 2], [0, 6.5, 2.2]],
    features: [{ type: 'puddle', at: 0.05, lat: 0.3 }, { type: 'puddle', at: 0.34, lat: -0.3 }, { type: 'oil', at: 0.52, lat: 0.25 }, { type: 'puddle', at: 0.85, lat: 0.4 }],
  },
  {
    id: 'glacier', name: N_('Frostbite Pass'), scenery: 'snow', light: 'day', weather: 'snow', music: 'ice',
    blurb: N_('Packed snow and glassy ice. Brake early, steer gently.'),
    width: 160, grip: 0.62, off: { grip: 0.45, drag: 1.3 }, rotate: 10,
    poly: [[0, 0, 3], [14, 0, 3], [19, 4, 2.5], [26, 2, 2.5], [28, 10, 3], [20, 14, 2.5], [12, 10, 2.5], [4, 14, 2.5], [-2, 8, 2.5]],
    features: [{ type: 'ice', at: 0.2, lat: 0, r: 70 }, { type: 'ice', at: 0.55, lat: 0.3, r: 60 }, { type: 'ice', at: 0.83, lat: -0.2, r: 70 }, { type: 'boost', at: 0.96, lat: 0 }],
  },
  {
    id: 'forest', name: N_('Autumn Woods'), scenery: 'forest', light: 'sunset', weather: 'leaves', music: 'forest',
    blurb: N_('A twisting dirt road through golden woods.'),
    width: 140, grip: 0.82, off: { grip: 0.6, drag: 1.3 }, rotate: 0,
    poly: [[0, 0, 2], [8, 0, 2], [10.5, 4, 2], [15.5, 4, 2], [18, 0, 2], [24, 0, 2], [24, 6.5, 2], [19, 9.5, 2], [24, 12.5, 2], [24, 17, 2], [13, 17, 2], [8.5, 12, 2], [4, 17, 2], [-2, 14, 2], [0, 7, 2]],
    features: [{ type: 'puddle', at: 0.15, lat: 0.3 }, { type: 'puddle', at: 0.5, lat: -0.35 }, { type: 'boost', at: 0.62, lat: 0 }],
  },
  {
    id: 'neon', name: N_('Neon Nights'), scenery: 'city', light: 'night', weather: null, music: 'neon',
    blurb: N_('A figure of eight through the city at night, over the flyover.'),
    width: 150, grip: 1, off: { grip: 0.8, drag: 1.0 }, rotate: 0,
    bridges: [[0.5, 0.66]],
    poly: [[0, 0, 3], [20, 14, 3], [20, 0, 3], [0, 14, 3]], start: 0.15,
    features: [{ type: 'boost', at: 0.02, lat: 0 }, { type: 'boost', at: 0.52, lat: 0 }, { type: 'oil', at: 0.3, lat: -0.3 }, { type: 'oil', at: 0.8, lat: 0.3 }],
  },
  {
    id: 'volcano', name: N_('Magma Ring'), scenery: 'volcano', light: 'night', weather: 'embers', music: 'volcano',
    blurb: N_('Black rock and rivers of lava. One slip and you are toast.'),
    width: 150, grip: 0.95, off: { grip: 0.7, drag: 1.2 }, rotate: 0,
    drops: [[0.18, 0.3, 'L'], [0.5, 0.58, 'R'], [0.8, 0.9, 'B']],
    ramps: [[0.94, 100]],
    poly: [[0, 0, 2.5], [16, 0, 2.5], [20, 5, 2.5], [26, 5, 2.5], [26, 14, 2.5], [18, 14, 2], [14, 9.5, 2], [8, 14, 2.5], [0, 14, 2.5], [-3, 7, 2.5]],
    features: [{ type: 'boost', at: 0.04, lat: 0 }, { type: 'oil', at: 0.66, lat: 0 }],
  },
  {
    id: 'beach', name: N_('Coral Coast'), scenery: 'beach', light: 'day', weather: null, music: 'beach',
    blurb: N_('Sun, palms and turquoise water. Boost pads all the way.'),
    width: 160, grip: 0.95, off: { grip: 0.55, drag: 1.5 }, rotate: 0,
    drops: [[0.3, 0.45, 'R']],
    poly: [[0, 0, 3], [10, -2, 3], [20, 0, 3], [28, -1, 3], [30, 7, 3], [22, 10.5, 3], [12, 9, 3], [4, 11, 3], [-2, 6, 3]],
    features: [{ type: 'boost', at: 0.1, lat: -0.3 }, { type: 'boost', at: 0.36, lat: 0.2 }, { type: 'boost', at: 0.7, lat: 0 }, { type: 'sand', at: 0.55, lat: -0.6, r: 55 }],
  },
  {
    id: 'workshop', name: N_('Toy Box'), scenery: 'workshop', light: 'day', weather: null, music: 'toy',
    blurb: N_('Racing across a giant workbench. Mind the gaps between the boards!'),
    width: 140, grip: 1.05, off: { grip: 0.85, drag: 0.8 }, rotate: 0,
    ramps: [[0.55, 90], [0.78, 90]],
    poly: [[0, 0, 2], [12, 0, 2], [12, 5, 2], [7, 5, 2], [7, 9.5, 2], [16, 9.5, 2], [16, 15, 2], [0, 15, 2]],
    features: [{ type: 'oil', at: 0.12, lat: 0.3 }, { type: 'boost', at: 0.52, lat: 0 }, { type: 'boost', at: 0.75, lat: 0 }, { type: 'oil', at: 0.9, lat: -0.3 }],
  },
  {
    id: 'moon', name: N_('Lunar Loop'), scenery: 'moon', light: 'night', weather: 'stars', music: 'space',
    blurb: N_('Low gravity: long jumps, little grip and deep craters.'),
    width: 170, grip: 0.7, off: { grip: 0.5, drag: 1.0 }, rotate: 0, gravity: 0.35,
    drops: [[0.42, 0.5, 'L'], [0.86, 0.92, 'R']],
    ramps: [0.05, [0.72, 130]],
    poly: [[0, 0, 3.5], [22, 0, 3.5], [27, 7, 3], [20, 10, 2.4], [25, 15, 2.4], [18, 19, 3.5], [4, 18, 3.5], [-3, 9, 3.5]],
    features: [{ type: 'boost', at: 0.02, lat: 0 }, { type: 'boost', at: 0.69, lat: 0 }],
  },
  {
    id: 'candy', name: N_('Sugar Rush'), scenery: 'candy', light: 'day', weather: 'sparkles', music: 'candy',
    blurb: N_('Lollipops, gumdrops and sticky chocolate puddles.'),
    width: 150, grip: 1, off: { grip: 0.7, drag: 1.2 }, rotate: 0,
    poly: [[0, 0, 2.5], [8, 0, 2.5], [11, 4, 2], [14, 0, 2.5], [22, 0, 2.5], [22, 8, 2.5], [15, 12, 2.5], [8, 9, 2], [2, 12, 2.5], [-2, 6, 2.5]],
    features: [{ type: 'oil', at: 0.2, lat: 0 }, { type: 'boost', at: 0.4, lat: 0 }, { type: 'oil', at: 0.66, lat: -0.35 }, { type: 'boost', at: 0.9, lat: 0 }],
  },
  {
    id: 'grandprix', name: N_('Grand Prix'), scenery: 'stadium', light: 'sunset', weather: 'confetti', music: 'finale',
    blurb: N_('The championship finale: long straights and a brutal hairpin.'),
    width: 160, grip: 1, off: { grip: 0.8, drag: 1.1 }, rotate: 0,
    poly: [[0, 0, 2.5], [30, 0, 2.5], [30, 7, 2.5], [20, 7, 2.2], [17, 11, 2.2], [27, 13, 2.5], [27, 18, 2.5], [2, 18, 2.5], [2, 11, 2.5], [9, 9, 1.7], [0, 5, 2.5]],
    features: [{ type: 'boost', at: 0.05, lat: 0 }, { type: 'boost', at: 0.6, lat: 0.3 }],
  },
];

export const CUPS = [
  { id: 'bronze', name: N_('Bronze Cup'), tracks: [0, 1, 2, 3], color: '#d08a4e' },
  { id: 'silver', name: N_('Silver Cup'), tracks: [4, 5, 6, 7], color: '#c9d3e0' },
  { id: 'gold', name: N_('Gold Cup'), tracks: [8, 9, 10, 11], color: '#ffd23f' },
  { id: 'grand', name: N_('Grand Tour'), tracks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], color: '#ff4f6d' },
];

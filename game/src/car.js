// The four solar-kite cars. Each has its own silhouette colour, top speed,
// acceleration and handling, so the cars play differently: the player's
// Ember is the all-rounder, the rivals trade speed for grip and back.

export const CARS = [
  {
    id: 'ember', name: 'EMBER', driver: 'You',
    body: '#ff7a1a', dark: '#c24e00', trim: '#ffd23e', glass: '#1c2b3a',
    topSpeed: 560, accel: 430, brake: 700, reverseAccel: 300, reverseSpeed: 170,
    number: '07', blurb: 'Balanced solar-kite — quick everywhere, master of none.',
  },
  {
    id: 'comet', name: 'COMET', driver: 'Rin',
    body: '#2ec4ff', dark: '#0e6ea8', trim: '#e8f7ff', glass: '#10202e',
    topSpeed: 585, accel: 380, brake: 640, reverseAccel: 280, reverseSpeed: 160,
    number: '12', blurb: 'Fastest on the straights, lazy out of slow corners.',
  },
  {
    id: 'viper', name: 'VIPER', driver: 'Sable',
    body: '#7dff5e', dark: '#2f9e1e', trim: '#12340a', glass: '#14261a',
    topSpeed: 545, accel: 470, brake: 760, reverseAccel: 320, reverseSpeed: 175,
    number: '23', blurb: 'Grippy and late-braking — quickest through the twisty bits.',
  },
  {
    id: 'dusk', name: 'DUSK', driver: 'Mara',
    body: '#c96bff', dark: '#7a2bb8', trim: '#ffe9ff', glass: '#241430',
    topSpeed: 555, accel: 440, brake: 690, reverseAccel: 300, reverseSpeed: 170,
    number: '41', blurb: 'Smooth and steady — rarely makes a mistake.',
  },
];

export const PLAYER_SPEC = CARS[0];
export const RIVAL_SPECS = [CARS[1], CARS[2], CARS[3]];

// km/h shown on the HUD for a forward speed in px/s.
export function speedKmh(pxPerSecond) {
  return Math.round(Math.abs(pxPerSecond) * 0.42);
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0 || !Number.isFinite(seconds)) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function positionWord(place) {
  return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`;
}

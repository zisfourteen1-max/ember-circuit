// The Ember Ring: a closed desert circuit defined by control points, sampled
// into a smooth centreline with Catmull-Rom interpolation. Also owns the
// boost pads, the start/finish line and the scattered desert dressing.

import { makeRng, makeNoise, pickFrom } from './random.js';

export const WORLD_W = 2600;
export const WORLD_H = 1700;
export const TRACK_HALF = 88;
export const TOTAL_LAPS = 3;

// Control points of the loop, clockwise. The start/finish line sits at point 0.
const CONTROL = [
  [430, 420], [950, 300], [1520, 310], [2010, 430], [2260, 720],
  [2100, 1010], [2210, 1300], [1790, 1460], [1390, 1310], [1090, 1460],
  [690, 1410], [450, 1110], [360, 760],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Sample the closed spline into dense centreline points with headings.
export function buildTrack() {
  const n = CONTROL.length;
  const pts = [];
  const STEP = 16;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < STEP; s++) {
      const t = s / STEP;
      pts.push({ x: catmullRom(p0[0], p1[0], p2[0], p3[0], t), y: catmullRom(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  // Heading + cumulative distance per sample.
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature at each sample (how sharply the road turns there): rivals
  // brake for it, and the racing line slows for it too.
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 4 + pts.length) % pts.length];
    const next = pts[(i + 4) % pts.length];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    pts[i].curve = Math.abs(d);
  }
  return { points: pts, length, startIndex: 0 };
}

// Boost pads sit on two long straights: one after the hairpin, one on the
// back straight. Each pad is a short stretch of centreline indices.
export function buildBoostPads(track) {
  const at = (fraction) => Math.floor(track.points.length * fraction);
  return [
    { index: at(0.16), width: 150, label: 'BOOST' },
    { index: at(0.58), width: 150, label: 'BOOST' },
  ];
}

// Desert dressing placed deterministically, kept off the asphalt.
export function buildDecor(track) {
  const rng = makeRng(20261203);
  const items = [];
  const kinds = ['cactus', 'cactus', 'rock', 'rock', 'dune', 'bones', 'shrub'];
  for (let tries = 0; tries < 900 && items.length < 150; tries++) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    const near = nearestOnTrack(track, x, y);
    if (near.dist < TRACK_HALF + 70) continue;
    items.push({ kind: pickFrom(rng, kinds), x, y, s: 0.7 + rng() * 0.9, r: rng() * Math.PI * 2 });
  }
  // Tyre stacks guard the outside of the two sharpest corners.
  const sharp = [...track.points].sort((a, b) => b.curve - a.curve).slice(0, 2);
  for (const p of sharp) {
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    for (const side of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        items.push({
          kind: 'tyres', x: p.x + nx * side * (TRACK_HALF + 26) + Math.cos(p.angle) * k * 46,
          y: p.y + ny * side * (TRACK_HALF + 26) + Math.sin(p.angle) * k * 46, s: 1, r: 0,
        });
      }
    }
  }
  return { items, noise: makeNoise(77) };
}

// Nearest centreline sample to a world point (coarse stride, then refine).
export function nearestOnTrack(track, x, y) {
  const pts = track.points;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < pts.length; i += 4) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let k = -4; k <= 4; k++) {
    const i = (best + k + pts.length) % pts.length;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD), point: pts[best] };
}

// Progress along the lap in [0, 1): distance of the nearest sample / length.
export function trackProgress(track, x, y) {
  const near = nearestOnTrack(track, x, y);
  return { progress: near.point.dist / track.length, index: near.index, dist: near.dist, point: near.point };
}

// Is a world point on the asphalt (within the half width)?
export function onTrack(track, x, y) {
  return nearestOnTrack(track, x, y).dist <= TRACK_HALF;
}

// Is a world point on a boost pad? Returns the pad or null.
export function boostPadAt(track, pads, x, y) {
  const near = nearestOnTrack(track, x, y);
  if (near.dist > TRACK_HALF - 12) return null;
  for (const pad of pads) {
    const span = pad.width / (track.length / track.points.length);
    let d = Math.abs(near.index - pad.index);
    d = Math.min(d, track.points.length - d);
    if (d < span / 2) return pad;
  }
  return null;
}

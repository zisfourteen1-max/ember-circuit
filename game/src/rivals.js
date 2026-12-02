// Rival drivers: each follows the racing line (the centreline, with its own
// lateral offset) and brakes for corners by reading the curvature ahead.
// A gentle rubber band keeps the field close for the whole race: a rival
// far behind the player goes a touch quicker, one far ahead a touch slower.

import { TOTAL_LAPS } from './track.js';

export function makeRival(spec, index, startPoint, startAngle) {
  return {
    spec, index,
    // Each rival hugs its own line so they spread across the road.
    lane: [-34, 0, 34][index % 3],
    wobble: index * 1.7,
    aggression: 0.92 + index * 0.05,
  };
}

// Target speed for a rival at a centreline sample: slow for sharp corners,
// flat out on straights, eased by rubber-banding against the player.
function rivalTargetSpeed(rival, sample, playerDistance, rivalDistance, trackLength) {
  const corner = sample.curve; // 0 on a straight, up to ~0.35 in a hairpin
  let target = rival.spec.topSpeed * (1 - Math.min(0.52, corner * 1.5));
  const gap = playerDistance - rivalDistance; // positive: rival is behind
  const band = Math.max(-0.06, Math.min(0.09, gap / trackLength * 0.9));
  return target * rival.aggression * (1 + band);
}

// Work out the input a rival would press this frame, then hand it to the
// shared physics step. Returns the input object.
export function rivalInput(rival, car, track, playerDistance, dt, raceTime) {
  const pts = track.points;
  const near = nearestOnTrackIndex(track, car.x, car.y);
  const ahead = Math.min(26, 10 + Math.floor(Math.abs(car.speed) / 45));
  const targetIdx = (near + ahead) % pts.length;
  const target = pts[targetIdx];
  // The rival aims at a point on its lane, a little ahead of the car.
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * rival.lane;
  const ty = target.y + ny * rival.lane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const targetSpeed = rivalTargetSpeed(rival, target, playerDistance, car.distance, track.length);
  const input = { up: false, down: false, left: false, right: false, drift: false };
  // Steering: only turn when the error is worth it, so rivals do not wiggle.
  if (diff > 0.06) input.right = true;
  else if (diff < -0.06) input.left = true;
  // Throttle: brake hard when the corner ahead wants much less speed.
  if (car.speed < targetSpeed) input.up = true;
  else if (car.speed > targetSpeed + 60) input.down = true;
  // A rival that has spun round (facing backwards) reverses briefly to recover.
  if (Math.abs(diff) > 2.2 && car.speed < 40) { input.up = false; input.down = true; }
  return input;
}

// Nearest centreline index for a rival (same coarse+refine search as track.js).
function nearestOnTrackIndex(track, x, y) {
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
  return best;
}

// Rank every car by lap progress (lap, then distance along the lap).
export function rankCars(cars) {
  const order = [...cars].sort((a, b) => b.distance - a.distance);
  const rank = new Map();
  order.forEach((c, i) => rank.set(c, i + 1));
  return { order, rank };
}

export { TOTAL_LAPS };

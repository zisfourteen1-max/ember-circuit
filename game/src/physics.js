// Arcade car physics: a velocity vector split into forward and lateral
// parts, strong lateral grip on asphalt, loose grip while drifting, and a
// speed penalty plus rumble off the road. All speeds are px/s; the HUD
// converts them to km/h.

import { nearestOnTrack, boostPadAt } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

// One car's live state. `spec` carries its tuning (see car.js).
export function makeCarState(spec, x, y, angle) {
  return {
    spec, x, y, angle,
    vx: 0, vy: 0,
    speed: 0,           // signed forward speed, px/s
    drift: false,
    offroad: false,
    boosting: 0,        // seconds of boost left
    boostCooldown: 0,
    skid: 0,            // 0..1 how hard the tyres are sliding
    distance: 0,        // total metres of road travelled (for progress)
    lap: 1,
    progress: 0,        // 0..1 along the current lap
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    topSpeed: 0,
    prevProgress: 0,
    crossed: false,     // set true the frame the car crosses the line
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function stepCar(car, input, dt, track, pads, raceTime) {
  const s = car.spec;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;

  // Decompose velocity into forward / lateral components.
  let fwd = car.vx * fx + car.vy * fy;
  let lat = car.vx * rx + car.vy * ry;

  const onRoad = nearestOnTrack(track, car.x, car.y).dist <= 88;
  car.offroad = !onRoad;

  // --- longitudinal: throttle, brake, drag, boost ---
  const maxSpeed = car.boosting > 0 ? s.topSpeed * 1.45 : s.topSpeed;
  if (input.up) fwd += s.accel * dt * (fwd < 0 ? 1.6 : 1);
  if (input.down) fwd -= (fwd > 20 ? s.brake : s.reverseAccel) * dt;
  if (!input.up && !input.down) fwd -= fwd * 0.35 * dt; // coast drag
  fwd -= fwd * Math.abs(fwd) * 0.00012 * dt;            // air drag
  if (car.offroad) fwd -= fwd * 1.4 * dt;               // sand drag
  if (fwd > maxSpeed) fwd = Math.max(maxSpeed, fwd - 900 * dt);
  if (fwd < -s.reverseSpeed) fwd = -s.reverseSpeed;

  // --- steering: sharper at low speed, muted at full speed; drift loosens it ---
  const speedFactor = clamp(Math.abs(fwd) / s.topSpeed, 0, 1);
  const steerAuthority = 2.6 * (1 - 0.55 * speedFactor);
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const dir = fwd >= 0 ? 1 : -1;
  car.angle += steer * steerAuthority * dir * dt * (car.drift ? 1.35 : 1);

  // --- lateral grip: drift (handbrake) lets the tail hang out ---
  car.drift = !!input.drift && Math.abs(fwd) > 120;
  const grip = car.drift ? 2.2 : (onRoad ? 9.5 : 5.0);
  lat -= lat * Math.min(1, grip * dt);
  car.skid = clamp(Math.abs(lat) / 260 + (car.drift ? 0.45 : 0), 0, 1);

  // Recombine and integrate.
  car.vx = fx * fwd + rx * lat;
  car.vy = fy * fwd + ry * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  if (Math.abs(fwd) > car.topSpeed) car.topSpeed = Math.abs(fwd);

  // --- boost pads: a short burst plus a cooldown so one pad pays once ---
  if (car.boostCooldown > 0) car.boostCooldown -= dt;
  if (car.boosting > 0) car.boosting -= dt;
  if (car.boostCooldown <= 0) {
    const pad = boostPadAt(track, pads, car.x, car.y);
    if (pad && fwd > 60) {
      car.boosting = 0.9;
      car.boostCooldown = 2.5;
    }
  }

  // --- lap progress: nearest sample, wrapped; crossing the line counts a lap ---
  const near = nearestOnTrack(track, car.x, car.y);
  const prog = near.point.dist / track.length;
  if (car.prevProgress > 0.85 && prog < 0.15) {
    car.crossed = true;
    const lapTime = raceTime - car.lapStart;
    car.lastLap = lapTime;
    if (lapTime > 1 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = raceTime;
  } else {
    car.crossed = false;
  }
  car.prevProgress = prog;
  car.progress = prog;
  car.distance = (car.lap - 1) * track.length + near.point.dist;
  return car;
}

// Keep a car inside the world: soft bounce off the desert edge.
export function clampToWorld(car) {
  const m = 30;
  if (car.x < m) { car.x = m; car.vx = Math.abs(car.vx) * 0.4; }
  if (car.x > 2600 - m) { car.x = 2600 - m; car.vx = -Math.abs(car.vx) * 0.4; }
  if (car.y < m) { car.y = m; car.vy = Math.abs(car.vy) * 0.4; }
  if (car.y > 1700 - m) { car.y = 1700 - m; car.vy = -Math.abs(car.vy) * 0.4; }
}

// Gentle car-to-car shove so rivals and the player cannot overlap.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

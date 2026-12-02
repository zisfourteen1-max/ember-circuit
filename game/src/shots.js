// Deterministic screenshot modes (?shot=menu | race | drift | finish) and a
// headless self-test (?selftest=1). Each shot mode places the cars at a fixed
// point of a fixed race, runs the simulation forward a fixed number of
// steps with scripted inputs, then freezes and sets window.__shotReady so
// the screenshot tool knows the frame is settled.

import { makeCarState } from './physics.js';
import { PLAYER_SPEC, RIVAL_SPECS } from './car.js';
import { TOTAL_LAPS } from './track.js';

export const SHOT_MODES = ['menu', 'race', 'drift', 'finish'];

// Grid start: player last on the grid, rivals ahead, staggered across the road.
export function gridPositions(track) {
  const pts = track.points;
  const start = pts[0];
  const back = (n) => pts[(pts.length - n + pts.length) % pts.length];
  const lane = (p, side) => {
    const nx = Math.cos(p.angle + Math.PI / 2) * side;
    const ny = Math.sin(p.angle + Math.PI / 2) * side;
    return { x: p.x + nx, y: p.y + ny, angle: p.angle };
  };
  return [
    { spec: PLAYER_SPEC, at: lane(back(26), -30) },
    { spec: RIVAL_SPECS[0], at: lane(back(14), 30) },
    { spec: RIVAL_SPECS[1], at: lane(back(14), -30) },
    { spec: RIVAL_SPECS[2], at: lane(back(2), 0) },
  ];
}

// Place a car at a fraction of the lap, facing along the road.
export function placeOnTrack(track, spec, fraction, laneOffset, speed) {
  const idx = Math.floor(track.points.length * fraction) % track.points.length;
  const p = track.points[idx];
  const nx = Math.cos(p.angle + Math.PI / 2) * laneOffset;
  const ny = Math.sin(p.angle + Math.PI / 2) * laneOffset;
  const car = makeCarState(spec, p.x + nx, p.y + ny, p.angle);
  car.prevProgress = fraction;
  car.progress = fraction;
  car.distance = fraction * track.length;
  const fx = Math.cos(p.angle);
  const fy = Math.sin(p.angle);
  car.vx = fx * speed;
  car.vy = fy * speed;
  car.speed = speed;
  return car;
}

// Scripted driving for shot setups: steer toward the racing line, full
// throttle, drift through the sharpest corner in the drift shot.
export function scriptedInput(car, track, driftZone) {
  const pts = track.points;
  const near = Math.floor(car.progress * pts.length) % pts.length;
  const ahead = pts[(near + 12) % pts.length];
  const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const input = { up: true, down: false, left: diff < -0.05, right: diff > 0.05, drift: false };
  // Brake early for a sharp corner ahead instead of sailing off the road.
  if (ahead.curve > 0.16 && car.speed > 320) {
    input.up = false;
    input.down = true;
  }
  if (driftZone && ahead.curve > 0.18 && car.speed > 200) {
    input.drift = true;
    input.right = diff > 0;
    input.left = diff < 0;
  }
  return input;
}

// A shot setup: { cars, lap, raceTime, steps, scripted, message, sub }.
// `steps` simulation steps of 1/60s run before the frame freezes.
export function shotSetup(mode, track) {
  if (mode === 'menu') {
    return { cars: null, steps: 0, message: '', sub: '', state: 'menu' };
  }
  if (mode === 'finish') {
    const cars = [
      placeOnTrack(track, PLAYER_SPEC, 0.995, -20, 420),
      placeOnTrack(track, RIVAL_SPECS[0], 0.985, 25, 380),
      placeOnTrack(track, RIVAL_SPECS[1], 0.975, -30, 370),
      placeOnTrack(track, RIVAL_SPECS[2], 0.96, 10, 360),
    ];
    cars[0].lap = TOTAL_LAPS;
    cars[0].bestLap = 61.42;
    cars[0].lastLap = 62.1;
    cars[0].topSpeed = 612;
    return { cars, steps: 40, message: '', sub: '', state: 'finish', raceTime: 187.6 };
  }
  if (mode === 'drift') {
    // The hairpin at ~42% of the lap: player sideways, rivals close behind.
    const cars = [
      placeOnTrack(track, PLAYER_SPEC, 0.40, -10, 330),
      placeOnTrack(track, RIVAL_SPECS[1], 0.385, 30, 300),
      placeOnTrack(track, RIVAL_SPECS[0], 0.375, -35, 290),
      placeOnTrack(track, RIVAL_SPECS[2], 0.36, 10, 280),
    ];
    cars[0].lap = 2;
    cars[0].lapStart = 61.4;
    cars[0].bestLap = 61.42;
    return { cars, steps: 55, driftZone: true, message: '', sub: '', state: 'racing', raceTime: 118.3 };
  }
  // Default: 'race' — mid lap 2 on the back straight, boost pad just ahead,
  // the player clearly leading with the whole field in frame and the HUD
  // fully lit.
  const cars = [
    placeOnTrack(track, PLAYER_SPEC, 0.56, -10, 480),
    placeOnTrack(track, RIVAL_SPECS[2], 0.53, 30, 470),
    placeOnTrack(track, RIVAL_SPECS[0], 0.515, -38, 460),
    placeOnTrack(track, RIVAL_SPECS[1], 0.50, 12, 450),
  ];
  cars[0].lap = 2;
  cars[0].lapStart = 61.4;
  cars[0].bestLap = 61.42;
  return { cars, steps: 25, message: '', sub: '', state: 'racing', raceTime: 122.8 };
}

// Headless self-test: drives the player with scripted input for up to 70
// simulated seconds, then reports whether the car moved, laps counted and
// the finish line works. The report lands in window.__test and #testout
// for --dump-dom.
export function runSelfTest(game) {
  const report = { moved: false, lapsCounted: false, finished: false, errors: [], frames: 0 };
  try {
    game.startRace();
    const dt = 1 / 60;
    for (let i = 0; i < 4200; i++) {
      const input = scriptedInput(game.player, game.track, true);
      game.stepRace(input, dt);
      report.frames++;
      if (game.player.distance > 500) report.moved = true;
      if (game.player.lap >= 2) report.lapsCounted = true;
      if (game.state === 'finished') { report.finished = true; break; }
    }
  } catch (err) {
    report.errors.push(String(err && err.message ? err.message : err));
  }
  report.finalLap = game.player.lap;
  report.finalDistance = Math.round(game.player.distance);
  report.finalSpeed = Math.round(game.player.speed);
  window.__test = report;
  const out = document.getElementById('testout');
  if (out) out.textContent = JSON.stringify(report);
  return report;
}

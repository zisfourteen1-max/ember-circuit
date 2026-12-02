// Ember Circuit — boot, game loop, race state machine, camera, countdown,
// pause/restart, deterministic screenshot modes and the headless self-test.
// The race itself lives in the modules this file wires together.

import { buildTrack, buildBoostPads, buildDecor, TOTAL_LAPS } from './track.js';
import { makeCarState, stepCar, clampToWorld, separateCars } from './physics.js';
import { PLAYER_SPEC, RIVAL_SPECS, positionWord } from './car.js';
import { makeRival, rivalInput, rankCars } from './rivals.js';
import { makeSkids, makeParticles, makeGroundCanvas, drawScene, drawMinimap } from './render.js';
import { makeHud } from './hud.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { gridPositions, shotSetup, scriptedInput, runSelfTest } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const selfTest = params.get('selftest') === '1';

window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(String(e.message || e.error || 'unknown error'));
});

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');

const track = buildTrack();
const pads = buildBoostPads(track);
const decor = buildDecor(track);
const ground = makeGroundCanvas(track, decor);
const skids = makeSkids();
const particles = makeParticles();
const hud = makeHud();
const input = makeInput();
const audio = makeAudio();

let state = 'menu'; // menu | countdown | racing | paused | finished
let cars = [];
let player = null;
let rivals = [];
let raceTime = 0;
let countdownT = 0;
let countdownShown = '';
let msgTimer = 0;
let pausedFrom = 'racing';
let wasBoosting = false;
let finishShown = false;

const cam = { x: track.points[0].x, y: track.points[0].y };
const VIEW_SCALE = 0.62;

function spawnGrid() {
  const grid = gridPositions(track);
  cars = grid.map((g) => {
    const car = makeCarState(g.spec, g.at.x, g.at.y, g.at.angle);
    car.distance = 0;
    car.prevProgress = 0.995;
    return car;
  });
  player = cars[0];
  rivals = cars.slice(1).map((car, i) => makeRival(car.spec, i, null, 0));
  return cars;
}

function resetRace() {
  spawnGrid();
  raceTime = 0;
  countdownT = 3.6;
  countdownShown = '';
  msgTimer = 0;
  finishShown = false;
  hud.reset();
  hud.hideResults();
  hud.hideMenu();
  state = 'countdown';
  audio.unlock();
}

function startRace() {
  resetRace();
}

function finishRace() {
  state = 'finished';
  const { rank } = rankCars(cars);
  const place = rank.get(player);
  player.finished = true;
  player.finishTime = raceTime;
  hud.setMessage('', '');
  hud.showResults(place, cars.length, raceTime, player.bestLap, player.topSpeed);
  audio.finishFanfare();
  audio.update(0, 0, false);
  finishShown = true;
}

function showCountdown() {
  const n = Math.ceil(countdownT - 0.6);
  if (n >= 1 && n <= 3) {
    const label = String(n);
    if (label !== countdownShown) {
      countdownShown = label;
      hud.setMessage(label, 'Get ready…');
      audio.countBeep(false);
    }
  } else if (countdownT <= 0.6 && countdownShown !== 'GO') {
    countdownShown = 'GO';
    hud.setMessage('GO!', '3 laps — beat the field to the line');
    audio.countBeep(true);
    msgTimer = 1.1;
  }
}

// One fixed simulation step of the race (player input + rival AI + effects).
function stepRace(playerInput, dt) {
  raceTime += dt;
  stepCar(player, playerInput, dt, track, pads, raceTime);
  clampToWorld(player);
  for (let i = 0; i < rivals.length; i++) {
    const rival = rivals[i];
    const car = cars[i + 1];
    const ri = rivalInput(rival, car, track, player.distance, dt, raceTime);
    stepCar(car, ri, dt, track, pads, raceTime);
    clampToWorld(car);
  }
  separateCars(cars);

  // Lap crossing: chime, a flash message, and the finish when lap 3 ends.
  if (player.crossed) {
    if (player.lap > TOTAL_LAPS) {
      finishRace();
      return;
    }
    audio.lapChime();
    hud.setMessage(`LAP ${Math.min(player.lap, TOTAL_LAPS)}`, player.lap === TOTAL_LAPS ? 'Final lap — make it count!' : '');
    msgTimer = 1.4;
  }
  for (const car of cars) {
    if (car.crossed && car !== player) {
      // A rival finishing does not end the race; the player keeps racing.
    }
  }

  // Boost whoosh on the rising edge, flames + smoke while it lasts.
  if (player.boosting > 0 && !wasBoosting) audio.boostWhoosh();
  wasBoosting = player.boosting > 0;

  // Skid marks + smoke while drifting, dust off-road, flames on boost.
  for (const car of cars) {
    if (car.drift && Math.abs(car.speed) > 120) {
      const bx = car.x - Math.cos(car.angle) * 18;
      const by = car.y - Math.sin(car.angle) * 18;
      skids.add(bx, by, car.angle);
      particles.driftSmoke(bx, by, car.angle);
    }
    if (car.offroad && Math.abs(car.speed) > 150) particles.dust(car.x, car.y);
    if (car.boosting > 0) {
      particles.boostFlame(car.x - Math.cos(car.angle) * 26, car.y - Math.sin(car.angle) * 26, car.angle);
    }
  }
  skids.update(dt);
  particles.update(dt);
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0 && state === 'racing') hud.clearMessage();
  }
}

function currentPosition() {
  const { rank } = rankCars(cars);
  return rank.get(player) || 4;
}

function render() {
  const vw = canvas.width;
  const vh = canvas.height;
  // Camera chases the player, clamped so the desert edge never shows void.
  const tx = Math.max(vw / VIEW_SCALE / 2 - 40, Math.min(2600 - vw / VIEW_SCALE / 2 + 40, player.x));
  const ty = Math.max(vh / VIEW_SCALE / 2 - 40, Math.min(1700 - vh / VIEW_SCALE / 2 + 40, player.y));
  cam.x += (tx - cam.x) * 0.12;
  cam.y += (ty - cam.y) * 0.12;
  drawScene(ctx, { camX: cam.x, camY: cam.y, scale: VIEW_SCALE, vw, vh }, track, pads, decor, ground, cars, player, skids, particles);
  drawMinimap(minimap, track, cars, player);
}

function frame(now) {
  const dt = Math.min(1 / 30, (now - frame.last) / 1000 || 1 / 60);
  frame.last = now;

  if (input.take('mute')) {
    audio.setMuted(!audio.isMuted());
    hud.setMuteLabel(audio.isMuted());
  }
  if (input.take('restart') && state !== 'menu') {
    resetRace();
  }
  if (input.take('start') && state === 'menu') {
    startRace();
  }
  if (input.take('pause') && (state === 'racing' || state === 'countdown' || state === 'paused')) {
    if (state === 'paused') {
      state = pausedFrom;
      hud.clearMessage();
    } else {
      pausedFrom = state;
      state = 'paused';
      hud.setMessage('PAUSED', 'Press P to keep racing');
    }
  }

  if (state === 'countdown') {
    countdownT -= dt;
    showCountdown();
    if (countdownT <= 0) {
      state = 'racing';
      hud.clearMessage();
    }
  } else if (state === 'racing') {
    stepRace(input.held, dt);
  }

  if (state === 'racing' || state === 'countdown' || state === 'paused' || state === 'finished') {
    const speedRatio = Math.abs(player.speed) / player.spec.topSpeed;
    audio.update(speedRatio, player.skid, state === 'racing');
    hud.update(player, currentPosition(), raceTime, state === 'racing');
    render();
  }
  if (!window.__shotReady) requestAnimationFrame(frame);
}

// ---- boot ----
spawnGrid();
hud.showMenu();
hud.setMuteLabel(false);
document.getElementById('startBtn').addEventListener('click', () => { audio.unlock(); startRace(); });
document.getElementById('againBtn').addEventListener('click', () => { audio.unlock(); resetRace(); });
document.getElementById('muteBtn').addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  hud.setMuteLabel(audio.isMuted());
});
canvas.addEventListener('pointerdown', () => audio.unlock());

// ---- deterministic screenshot modes: build the scene, run fixed steps, freeze ----
if (shotMode) {
  const setup = shotSetup(shotMode, track);
  if (setup.state === 'menu') {
    state = 'menu';
    hud.showMenu();
    render();
  } else {
    cars = setup.cars;
    player = cars[0];
    rivals = cars.slice(1).map((car, i) => makeRival(car.spec, i, null, 0));
    raceTime = setup.raceTime || 0;
    for (const car of cars) car.lapStart = raceTime - 61.4;
    player.lap = cars[0].lap || 1;
    state = 'racing';
    hud.hideMenu();
    hud.hideResults();
    const dt = 1 / 60;
    for (let s = 0; s < setup.steps; s++) {
      const inp = scriptedInput(player, track, setup.driftZone);
      stepRace(inp, dt);
      if (state === 'finished') break;
    }
    if (setup.state === 'finish' && state !== 'finished') {
      // Force the finish screen for the results shot.
      state = 'finished';
      hud.showResults(1, cars.length, setup.raceTime || 187.6, player.bestLap || 61.42, player.topSpeed || 612);
    }
    if (setup.state === 'finish') hud.setMessage('', '');
    // Centre the camera on the player before the frozen render.
    cam.x = player.x;
    cam.y = player.y;
    hud.update(player, currentPosition(), raceTime, true);
    render();
  }
  window.__shotReady = true;
} else if (selfTest) {
  const game = { get player() { return player; }, get state() { return state; }, track, startRace, stepRace };
  const report = runSelfTest(game);
  render();
  window.__shotReady = true;
} else {
  frame.last = performance.now();
  requestAnimationFrame(frame);
}

// Exposed for the self-test and debugging.
window.__game = { get player() { return player; }, get state() { return state; }, track, startRace, stepRace };

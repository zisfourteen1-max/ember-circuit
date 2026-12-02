// All canvas drawing: desert ground, the asphalt ring with curbs and the
// chequered start line, boost pads, cars with distinct silhouettes, skid
// marks, dust and drift smoke, boost flames, and the track minimap.

import { WORLD_W, WORLD_H, TRACK_HALF } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './physics.js';

// A scrolling list of fading skid marks left by drifting cars.
export function makeSkids() {
  const marks = [];
  return {
    add(x, y, angle) {
      marks.push({ x, y, angle, life: 1 });
      if (marks.length > 420) marks.shift();
    },
    update(dt) {
      for (let i = marks.length - 1; i >= 0; i--) {
        marks[i].life -= dt * 0.16;
        if (marks[i].life <= 0) marks.splice(i, 1);
      }
    },
    draw(ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const m of marks) {
        ctx.strokeStyle = `rgba(20,12,6,${0.5 * m.life})`;
        ctx.lineWidth = 5;
        const dx = Math.cos(m.angle) * 14;
        const dy = Math.sin(m.angle) * 14;
        ctx.beginPath();
        ctx.moveTo(m.x - dx, m.y - dy);
        ctx.lineTo(m.x + dx, m.y + dy);
        ctx.stroke();
      }
      ctx.restore();
    },
  };
}

// Dust, smoke and spark particles.
export function makeParticles() {
  const parts = [];
  return {
    spawn(x, y, vx, vy, life, size, color) {
      parts.push({ x, y, vx, vy, life, maxLife: life, size, color });
      if (parts.length > 500) parts.shift();
    },
    driftSmoke(x, y, angle) {
      const a = angle + Math.PI + (Math.random() - 0.5) * 0.9;
      this.spawn(x, y, Math.cos(a) * 40, Math.sin(a) * 40, 0.9, 9 + Math.random() * 8, 'smoke');
    },
    dust(x, y) {
      this.spawn(x, y, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, 0.7, 6 + Math.random() * 6, 'dust');
    },
    boostFlame(x, y, angle) {
      const a = angle + Math.PI;
      this.spawn(x, y, Math.cos(a) * 120, Math.sin(a) * 120, 0.28, 7 + Math.random() * 5, 'flame');
    },
    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) parts.splice(i, 1);
      }
    },
    draw(ctx) {
      for (const p of parts) {
        const t = p.life / p.maxLife;
        if (p.color === 'smoke') ctx.fillStyle = `rgba(230,225,215,${0.5 * t})`;
        else if (p.color === 'dust') ctx.fillStyle = `rgba(214,178,120,${0.55 * t})`;
        else ctx.fillStyle = `rgba(255,${Math.floor(120 + 100 * t)},30,${0.9 * t})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}

// Pre-render the desert floor once: sand gradient + noise speckle.
export function makeGroundCanvas(track, decor) {
  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 200, WORLD_W / 2, WORLD_H / 2, 1600);
  grad.addColorStop(0, '#e8b96f');
  grad.addColorStop(0.6, '#d9a55c');
  grad.addColorStop(1, '#b9833f');
  g.fillStyle = grad;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  // Soft dunes from the noise field.
  for (let y = 0; y < WORLD_H; y += 46) {
    for (let x = 0; x < WORLD_W; x += 46) {
      const n = decor.noise(x, y);
      if (n > 0.62) {
        g.fillStyle = `rgba(255,220,150,${(n - 0.62) * 0.9})`;
        g.beginPath();
        g.ellipse(x + 23, y + 23, 34, 16, 0.4, 0, Math.PI * 2);
        g.fill();
      } else if (n < 0.38) {
        g.fillStyle = `rgba(120,70,20,${(0.38 - n) * 0.7})`;
        g.beginPath();
        g.ellipse(x + 23, y + 23, 30, 14, -0.3, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  return c;
}

function traceCentreline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawDecorItem(g, item) {
  g.save();
  g.translate(item.x, item.y);
  g.rotate(item.r);
  g.scale(item.s, item.s);
  if (item.kind === 'cactus') {
    g.fillStyle = '#2f7a3a';
    g.fillRect(-5, -34, 10, 44);
    g.fillRect(-18, -18, 13, 8);
    g.fillRect(-18, -26, 8, 16);
    g.fillRect(5, -10, 13, 8);
    g.fillRect(10, -20, 8, 18);
    g.fillStyle = '#57a85e';
    g.fillRect(-2, -34, 3, 44);
  } else if (item.kind === 'rock') {
    g.fillStyle = '#8a6a4a';
    g.beginPath();
    g.moveTo(-16, 8); g.lineTo(-10, -12); g.lineTo(6, -14); g.lineTo(16, 4); g.lineTo(8, 10);
    g.closePath(); g.fill();
    g.fillStyle = '#a8845e';
    g.beginPath();
    g.moveTo(-10, -12); g.lineTo(6, -14); g.lineTo(10, -4); g.lineTo(-4, -2);
    g.closePath(); g.fill();
  } else if (item.kind === 'dune') {
    g.fillStyle = 'rgba(255,224,160,.5)';
    g.beginPath(); g.ellipse(0, 0, 42, 18, 0, 0, Math.PI * 2); g.fill();
  } else if (item.kind === 'shrub') {
    g.fillStyle = '#6d8a3a';
    for (const [ox, oy, r] of [[-8, 0, 9], [6, -4, 10], [0, 6, 8]]) {
      g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.fill();
    }
  } else if (item.kind === 'bones') {
    g.strokeStyle = '#efe6d0';
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 12, 0.3, Math.PI * 1.4); g.stroke();
    g.beginPath(); g.moveTo(-12, 4); g.lineTo(12, -4); g.stroke();
  } else if (item.kind === 'tyres') {
    g.fillStyle = '#1d1d22';
    g.beginPath(); g.arc(0, 0, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a3a42';
    g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c8c8d0';
    g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function drawCarShape(ctx, spec, isPlayer) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  ctx.save();
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 8);
  ctx.fill();
  // Body.
  ctx.fillStyle = spec.body;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 9);
  ctx.fill();
  // Nose stripe + side trim.
  ctx.fillStyle = spec.trim;
  ctx.fillRect(L / 2 - 8, -W / 2 + 3, 5, W - 6);
  ctx.fillStyle = spec.dark;
  ctx.fillRect(-L / 2 + 4, -W / 2 + 2, 6, W - 4);
  // Cockpit glass.
  ctx.fillStyle = spec.glass;
  ctx.beginPath();
  ctx.roundRect(-4, -W / 2 + 5, 14, W - 10, 5);
  ctx.fill();
  // Rear wing (player's kite wing is wider and gold-trimmed).
  ctx.fillStyle = spec.dark;
  ctx.fillRect(-L / 2 - 3, -W / 2 - 3, 5, W + 6);
  if (isPlayer) {
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-L / 2 - 3, -W / 2 - 3, 2, W + 6);
  }
  // Number roundel on the roof.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(2, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.number, 2, 0.5);
  ctx.restore();
}

// The whole scene, drawn in world space under the camera transform.
export function drawScene(ctx, view, track, pads, decor, ground, cars, player, skids, particles) {
  const { camX, camY, scale, vw, vh } = view;
  ctx.save();
  ctx.clearRect(0, 0, vw, vh);
  // Sand everywhere the camera can see, so the desert never shows void
  // when the camera looks past the world's edge.
  ctx.fillStyle = '#d9a55c';
  ctx.fillRect(0, 0, vw, vh);
  ctx.translate(vw / 2, vh / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);
  ctx.fillStyle = '#d9a55c';
  ctx.fillRect(-1600, -1600, WORLD_W + 3200, WORLD_H + 3200);

  // Ground + dressing.
  ctx.drawImage(ground, 0, 0);
  for (const item of decor.items) drawDecorItem(ctx, item);

  // Asphalt: wide dark band, then red/white curbs on both edges.
  const pts = track.points;
  traceCentreline(ctx, pts);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = TRACK_HALF * 2 + 16;
  ctx.stroke();
  ctx.strokeStyle = '#33333a';
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.stroke();
  ctx.strokeStyle = '#c23b2e';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 26]);
  ctx.strokeStyle = '#c23b2e';
  traceCentreline(ctx, pts);
  ctx.lineWidth = TRACK_HALF * 2 - 6;
  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  ctx.setLineDash([30, 46]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      const nx = Math.cos(p.angle + Math.PI / 2) * side * (TRACK_HALF - 5);
      const ny = Math.sin(p.angle + Math.PI / 2) * side * (TRACK_HALF - 5);
      if (i === 0) ctx.moveTo(p.x + nx, p.y + ny);
      else ctx.lineTo(p.x + nx, p.y + ny);
    }
    ctx.stroke();
  }

  // Boost pads: a glowing stretch of the asphalt itself, stroked along the
  // centreline so it follows the road's curve instead of sticking out.
  const now = performance.now() / 300;
  for (const pad of pads) {
    const span = Math.floor(pad.width / (track.length / pts.length));
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = -span / 2; k <= span / 2; k++) {
      const p = pts[(pad.index + Math.round(k) + pts.length) % pts.length];
      if (k === -span / 2) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    const pulse = 0.5 + 0.3 * Math.sin(now);
    ctx.strokeStyle = `rgba(255,150,30,${pulse})`;
    ctx.lineWidth = TRACK_HALF * 2 - 70;
    ctx.stroke();
    // Chevrons on top, spaced along the pad so each reads on its own.
    ctx.fillStyle = '#ffe9b0';
    for (const k of [-3, 0, 3]) {
      const p = pts[(pad.index + k + pts.length) % pts.length];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.moveTo(-11, -44); ctx.lineTo(11, -44); ctx.lineTo(21, 0);
      ctx.lineTo(11, 44); ctx.lineTo(-11, 44); ctx.lineTo(-21, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Chequered start/finish line across the road at point 0.
  const s0 = pts[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle + Math.PI / 2);
  const rows = 2;
  const cols = 10;
  const cw = (TRACK_HALF * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-TRACK_HALF + c * cw, -14 + r * 14, cw, 14);
    }
  }
  ctx.restore();

  // Skid marks, then particles under the cars.
  skids.draw(ctx);
  particles.draw(ctx);

  // Cars, furthest first so the player draws on top when overlapping.
  const sorted = [...cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
  for (const car of sorted) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    drawCarShape(ctx, car.spec, car === player);
    // Boost flame behind the car.
    if (car.boosting > 0) {
      ctx.fillStyle = 'rgba(255,170,40,.9)';
      ctx.beginPath();
      ctx.moveTo(-CAR_LENGTH / 2 - 4, -7);
      ctx.lineTo(-CAR_LENGTH / 2 - 22 - Math.random() * 10, 0);
      ctx.lineTo(-CAR_LENGTH / 2 - 4, 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Name tag above rivals.
    if (car !== player) {
      ctx.save();
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillText(car.spec.name, car.x + 1, car.y - 26);
      ctx.fillStyle = '#fff';
      ctx.fillText(car.spec.name, car.x, car.y - 27);
      ctx.restore();
    }
  }

  // Next-corner arrow above the player: points at the road ahead.
  const aheadIdx = (Math.floor(player.progress * pts.length) + 60) % pts.length;
  const ap = pts[aheadIdx];
  ctx.save();
  ctx.translate(player.x, player.y - 52);
  ctx.fillStyle = 'rgba(255,210,62,.95)';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(10, 6); ctx.lineTo(4, 6); ctx.lineTo(4, 14);
  ctx.lineTo(-4, 14); ctx.lineTo(-4, 6); ctx.lineTo(-10, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.restore();
}

// Minimap: the whole ring, dots for cars, gold dot for the player.
export function drawMinimap(canvas, track, cars, player) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  const sx = (W - 24) / WORLD_W;
  const sy = (H - 24) / WORLD_H;
  const sc = Math.min(sx, sy);
  const ox = (W - WORLD_W * sc) / 2;
  const oy = (H - WORLD_H * sc) / 2;
  const pts = track.points;
  g.beginPath();
  g.moveTo(ox + pts[0].x * sc, oy + pts[0].y * sc);
  for (let i = 1; i < pts.length; i++) g.lineTo(ox + pts[i].x * sc, oy + pts[i].y * sc);
  g.closePath();
  g.strokeStyle = '#ffd23e';
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = '#33333a';
  g.lineWidth = 3;
  g.stroke();
  for (const car of cars) {
    g.fillStyle = car === player ? '#ffd23e' : car.spec.body;
    g.beginPath();
    g.arc(ox + car.x * sc, oy + car.y * sc, car === player ? 6 : 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 1;
    g.stroke();
  }
  // Start line tick.
  g.fillStyle = '#fff';
  g.fillRect(ox + pts[0].x * sc - 3, oy + pts[0].y * sc - 3, 6, 6);
}

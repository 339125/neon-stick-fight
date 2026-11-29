// stage.js - the two painted arenas. Each skin is baked once into a cached
// canvas at backbuffer resolution, then a thin animated layer (dust, embers,
// barrier pulsation) is drawn on top every frame. No images, no network.

import { DESIGN, GROUND_Y, RENDER_SCALE, STAGES } from './config.js';
import { makeRandom } from './random.js';

const W = DESIGN.width;
const H = DESIGN.height;
const TAU = Math.PI * 2;

// ---- deterministic dressing ------------------------------------------------

const DOCK_TOWERS = (() => {
  const rng = makeRandom(0x51a7);
  const towers = [];
  let x = -30;
  while (x < W + 40) {
    const w = 26 + rng() * 74;
    const h = 26 + rng() * 150;
    towers.push({ x, w, h, hue: rng() > 0.5 ? 0 : 1, lit: rng() });
    x += w + 6 + rng() * 22;
  }
  return towers;
})();

const DOCK_DUST = (() => {
  const rng = makeRandom(0x2f19);
  return Array.from({ length: 46 }, () => ({
    x: rng() * W,
    y: 120 + rng() * 400,
    size: 0.7 + rng() * 1.8,
    speed: 4 + rng() * 16,
    phase: rng() * TAU,
    cyan: rng() > 0.35,
  }));
})();

const ROOF_STARS = (() => {
  const rng = makeRandom(0x7c31);
  return Array.from({ length: 70 }, () => ({
    x: rng() * W,
    y: rng() * 220,
    r: 0.6 + rng() * 1.4,
    tw: rng() * TAU,
  }));
})();

const ROOF_EMBERS = (() => {
  const rng = makeRandom(0x1d77);
  return Array.from({ length: 34 }, () => ({
    x: rng() * W,
    y: 140 + rng() * 380,
    size: 0.8 + rng() * 1.7,
    speed: 8 + rng() * 20,
    phase: rng() * TAU,
  }));
})();

const SIGN_PANELS = (() => {
  const rng = makeRandom(0x3ab9);
  return Array.from({ length: 9 }, (_, i) => ({
    x: 40 + i * 104 + rng() * 20,
    y: 120 + rng() * 40,
    w: 46 + rng() * 46,
    h: 12 + rng() * 30,
    warm: rng() > 0.4,
  }));
})();

// ---- shared helpers --------------------------------------------------------

function fillSky(ctx, colors) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, colors[0]);
  sky.addColorStop(0.55, colors[1]);
  sky.addColorStop(0.78, colors[2]);
  sky.addColorStop(1, colors[3]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
}

function floorSlab(ctx, top, tint) {
  const floor = ctx.createLinearGradient(0, top - 6, 0, H);
  floor.addColorStop(0, tint[0]);
  floor.addColorStop(0.35, tint[1]);
  floor.addColorStop(1, tint[2]);
  ctx.fillStyle = floor;
  ctx.fillRect(0, top - 6, W, H - top + 6);
}

function edgeLine(ctx, colors) {
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(' + colors[0] + ',0.05)');
  edge.addColorStop(0.2, 'rgba(' + colors[0] + ',0.55)');
  edge.addColorStop(0.5, 'rgba(235,255,255,0.9)');
  edge.addColorStop(0.8, 'rgba(' + colors[1] + ',0.55)');
  edge.addColorStop(1, 'rgba(' + colors[1] + ',0.05)');
  ctx.save();
  ctx.shadowColor = 'rgba(' + colors[0] + ',0.8)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = edge;
  ctx.fillRect(0, GROUND_Y - 1.5, W, 3);
  ctx.restore();
}

// Barrier posts: the vertical energy walls a bounced fighter hits.
function barrierPosts(ctx, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    const x = side < 0 ? 40 : 920;
    const g = ctx.createLinearGradient(x, GROUND_Y - 320, x, GROUND_Y);
    g.addColorStop(0, 'rgba(' + color + ',0)');
    g.addColorStop(0.55, 'rgba(' + color + ',' + (0.1 * alpha).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + color + ',' + (0.22 * alpha).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(x - 9, GROUND_Y - 320, 18, 320);
    ctx.strokeStyle = 'rgba(' + color + ',' + (0.55 * alpha).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - 310);
    ctx.lineTo(x, GROUND_Y - 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- stage one: the docks ---------------------------------------------------

function paintDocks(ctx) {
  const info = STAGES[0];
  fillSky(ctx, info.sky);

  const fogC = ctx.createRadialGradient(300, 330, 20, 300, 330, 460);
  fogC.addColorStop(0, 'rgba(' + info.fog[0] + ',0.09)');
  fogC.addColorStop(1, 'rgba(' + info.fog[0] + ',0)');
  ctx.fillStyle = fogC;
  ctx.fillRect(0, 0, W, H);

  const fogM = ctx.createRadialGradient(660, 330, 20, 660, 330, 460);
  fogM.addColorStop(0, 'rgba(' + info.fog[1] + ',0.08)');
  fogM.addColorStop(1, 'rgba(' + info.fog[1] + ',0)');
  ctx.fillStyle = fogM;
  ctx.fillRect(0, 0, W, H);

  // distant skyline for depth
  for (const t of DOCK_TOWERS) {
    const top = GROUND_Y - 60 - t.h;
    ctx.fillStyle = 'rgba(5,8,16,0.92)';
    ctx.fillRect(t.x, top, t.w, t.h + 60);
    ctx.fillStyle = t.hue === 0 ? 'rgba(87,246,255,0.10)' : 'rgba(255,123,242,0.10)';
    ctx.fillRect(t.x, top, t.w, 1.4);
    if (t.lit > 0.55) {
      ctx.fillStyle = 'rgba(255,209,102,0.16)';
      for (let wy = top + 12; wy < GROUND_Y - 30; wy += 26) {
        for (let wx = t.x + 8; wx < t.x + t.w - 6; wx += 20) {
          if ((wx * 7 + wy * 13) % 5 < 2) ctx.fillRect(wx, wy, 3, 5);
        }
      }
    }
  }

  // crane silhouettes: the docks read as a working port, not just a city
  ctx.save();
  ctx.strokeStyle = 'rgba(8,14,24,0.95)';
  ctx.lineWidth = 7;
  for (const base of [140, 742]) {
    ctx.beginPath();
    ctx.moveTo(base, GROUND_Y - 40);
    ctx.lineTo(base + 10, GROUND_Y - 250);
    ctx.lineTo(base + 10, GROUND_Y - 262);
    ctx.lineTo(base + 132, GROUND_Y - 268);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(base + 10, GROUND_Y - 258);
    ctx.lineTo(base + 46, GROUND_Y - 212);
    ctx.moveTo(base + 132, GROUND_Y - 268);
    ctx.lineTo(base + 118, GROUND_Y - 214);
    ctx.stroke();
    ctx.lineWidth = 7;
  }
  ctx.restore();

  // back-wall grid
  ctx.save();
  ctx.strokeStyle = 'rgba(' + info.grid + ',0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, GROUND_Y - 40); ctx.stroke();
  }
  for (let y = 120; y < GROUND_Y - 40; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.restore();

  // arena rings behind the fighters
  ctx.save();
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(87,246,255,0.055)' : 'rgba(255,123,242,0.05)';
    ctx.beginPath();
    ctx.ellipse(480, 300, 176 + i * 34, 168 + i * 30, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  // side light pillars
  for (const [x, color] of [[92, info.fog[0]], [868, info.fog[1]]]) {
    const g = ctx.createLinearGradient(x, 120, x, GROUND_Y);
    g.addColorStop(0, 'rgba(' + color + ',0)');
    g.addColorStop(0.5, 'rgba(' + color + ',0.16)');
    g.addColorStop(1, 'rgba(' + color + ',0.02)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 2.5, 120, 5, GROUND_Y - 120);
    ctx.fillStyle = 'rgba(' + color + ',0.10)';
    ctx.fillRect(x - 12, 120, 24, GROUND_Y - 120);
  }

  floorSlab(ctx, GROUND_Y, ['#0b1424', '#080d18', '#04060c']);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.clip();
  ctx.lineWidth = 1;
  for (let i = -14; i <= 14; i += 1) {
    const bx = 480 + i * 74;
    ctx.strokeStyle = 'rgba(' + info.grid + ',0.10)';
    ctx.beginPath();
    ctx.moveTo(480 + i * 10, GROUND_Y - 20);
    ctx.lineTo(bx, H + 10);
    ctx.stroke();
  }
  for (let i = 1; i < 11; i += 1) {
    const y = GROUND_Y + Math.pow(i / 10, 1.75) * (H - GROUND_Y) * 1.06;
    ctx.strokeStyle = 'rgba(' + info.grid + ',' + (0.13 - i * 0.008).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  edgeLine(ctx, info.edge);

  // wet sheen: two long reflections either side of centre
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, color, w] of [[300, info.fog[0], 90], [660, info.fog[1], 110]]) {
    const sheen = ctx.createLinearGradient(x - w, GROUND_Y, x + w, H);
    sheen.addColorStop(0, 'rgba(' + color + ',0)');
    sheen.addColorStop(0.5, 'rgba(' + color + ',0.09)');
    sheen.addColorStop(1, 'rgba(' + color + ',0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x - w, GROUND_Y, w * 2, H - GROUND_Y);
  }
  const pool = ctx.createRadialGradient(480, GROUND_Y + 40, 10, 480, GROUND_Y + 40, 320);
  pool.addColorStop(0, 'rgba(70,150,220,0.10)');
  pool.addColorStop(1, 'rgba(70,150,220,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.restore();

  barrierPosts(ctx, info.barrier, 1);
}

// ---- stage two: the rooftop -------------------------------------------------

function paintRoof(ctx) {
  const info = STAGES[1];
  fillSky(ctx, info.sky);

  // low sun glow on the horizon
  const sun = ctx.createRadialGradient(700, 352, 10, 700, 352, 420);
  sun.addColorStop(0, 'rgba(255,150,86,0.42)');
  sun.addColorStop(0.35, 'rgba(255,96,120,0.20)');
  sun.addColorStop(1, 'rgba(255,96,120,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, GROUND_Y);

  // stars and a hard moon
  ctx.save();
  for (const s of ROOF_STARS) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.tw);
    ctx.fillStyle = '#ffe9d0';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const moon = ctx.createRadialGradient(206, 118, 4, 206, 118, 120);
  moon.addColorStop(0, 'rgba(255,240,220,0.20)');
  moon.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(206, 118, 120, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,246,232,0.92)';
  ctx.beginPath();
  ctx.arc(206, 118, 34, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,236,214,0.35)';
  ctx.beginPath();
  ctx.arc(216, 110, 30, 0, TAU);
  ctx.fill();

  // city far below: a dark band of roofs with warm windows
  const city = ctx.createLinearGradient(0, 330, 0, GROUND_Y);
  city.addColorStop(0, 'rgba(20,10,26,0.2)');
  city.addColorStop(1, '#120a18');
  ctx.fillStyle = city;
  ctx.fillRect(0, 330, W, GROUND_Y - 330);

  const rng = makeRandom(0x6b13);
  let bx = -20;
  while (bx < W + 30) {
    const bw = 30 + rng() * 70;
    const bh = 20 + rng() * 90;
    const top = GROUND_Y - 26 - bh;
    ctx.fillStyle = 'rgba(12,7,18,0.92)';
    ctx.fillRect(bx, top, bw, bh + 26);
    if (rng() > 0.35) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,196,120,0.30)' : 'rgba(255,120,180,0.22)';
      for (let wy = top + 8; wy < GROUND_Y - 34; wy += 12) {
        for (let wx = bx + 5; wx < bx + bw - 5; wx += 11) {
          if ((wx * 3 + wy * 7) % 7 < 3) ctx.fillRect(wx, wy, 3, 4);
        }
      }
    }
    bx += bw + 4 + rng() * 12;
  }

  // neon signs floating over the skyline
  for (const p of SIGN_PANELS) {
    const color = p.warm ? '255,170,96' : '255,84,170';
    ctx.fillStyle = 'rgba(' + color + ',0.10)';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(' + color + ',0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    ctx.fillStyle = 'rgba(255,236,220,0.35)';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(p.x + 6, p.y + 5 + i * 5, p.w - 12 - i * 6, 1.6);
    }
  }

  // rooftop deck
  floorSlab(ctx, GROUND_Y, ['#221018', '#170b12', '#0a0508']);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.clip();
  ctx.strokeStyle = 'rgba(' + info.grid + ',0.10)';
  ctx.lineWidth = 1;
  for (let i = -10; i <= 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(480 + i * 22, GROUND_Y - 6);
    ctx.lineTo(480 + i * 92, H + 10);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const y = GROUND_Y + Math.pow(i / 8, 1.8) * (H - GROUND_Y) * 1.05;
    ctx.strokeStyle = 'rgba(' + info.grid + ',' + (0.10 - i * 0.009).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // hazard stripes along the lip
  ctx.globalAlpha = 0.5;
  for (let x = -20; x < W + 40; x += 34) {
    ctx.fillStyle = 'rgba(255,150,70,0.22)';
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 6);
    ctx.lineTo(x + 16, GROUND_Y + 6);
    ctx.lineTo(x + 8, GROUND_Y + 16);
    ctx.lineTo(x - 8, GROUND_Y + 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  edgeLine(ctx, info.edge);

  // water tank and antenna silhouettes at the sides
  ctx.save();
  ctx.fillStyle = 'rgba(10,6,12,0.96)';
  ctx.fillRect(812, GROUND_Y - 150, 74, 150);
  ctx.fillRect(838, GROUND_Y - 200, 6, 54);
  ctx.beginPath();
  ctx.arc(841, GROUND_Y - 206, 9, 0, TAU);
  ctx.fill();
  ctx.fillRect(96, GROUND_Y - 120, 4, 120);
  ctx.fillStyle = 'rgba(255,120,170,0.5)';
  ctx.beginPath();
  ctx.arc(98, GROUND_Y - 124, 3.4, 0, TAU);
  ctx.fill();
  ctx.restore();

  barrierPosts(ctx, info.barrier, 1);
}

// ---- cache and animated layer ----------------------------------------------

const cache = [null, null];

function bake(index) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * RENDER_SCALE);
  canvas.height = Math.round(H * RENDER_SCALE);
  const cctx = canvas.getContext('2d');
  cctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
  if (index === 0) paintDocks(cctx);
  else paintRoof(cctx);
  cache[index] = canvas;
  return canvas;
}

function drawDust(ctx, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const d of DOCK_DUST) {
    const y = ((d.y - time * d.speed) % 540 + 540) % 540;
    const x = d.x + Math.sin(time * 0.6 + d.phase) * 12;
    ctx.globalAlpha = 0.10 + 0.16 * (0.5 + 0.5 * Math.sin(time * 1.7 + d.phase));
    ctx.fillStyle = d.cyan ? '#57f6ff' : '#ff7bf2';
    ctx.beginPath();
    ctx.arc(x, y, d.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawEmbers(ctx, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of ROOF_EMBERS) {
    const y = ((e.y - time * e.speed) % 420 + 420) % 420;
    const x = e.x + Math.sin(time * 0.9 + e.phase) * 18;
    ctx.globalAlpha = 0.12 + 0.2 * (0.5 + 0.5 * Math.sin(time * 2.1 + e.phase));
    ctx.fillStyle = '#ffb066';
    ctx.beginPath();
    ctx.arc(x, y + 80, e.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStage(ctx, index, time) {
  const i = index === 1 ? 1 : 0;
  const canvas = cache[i] || bake(i);
  ctx.drawImage(canvas, 0, 0, W, H);
  if (i === 0) drawDust(ctx, time);
  else drawEmbers(ctx, time);

  // the barrier breathes, so its edge is always readable during a wall bounce
  const info = STAGES[i];
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    const x = side < 0 ? 40 : 920;
    const g = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    g.addColorStop(0, 'rgba(' + info.barrier + ',0)');
    g.addColorStop(0.5, 'rgba(' + info.barrier + ',' + (0.05 + pulse * 0.05).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + info.barrier + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 14, GROUND_Y - 300, 28, 300);
  }
  ctx.restore();
}

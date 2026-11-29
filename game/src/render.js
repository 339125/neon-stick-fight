// render.js - every pixel: neon arena, procedural stick-fighters, HUD with
// health bars and pips, KO/win/pause overlays and the title screen.

import { DESIGN, GROUND_Y, PALETTE, FONT, FONT_MONO, RULES, RENDER_SCALE } from './config.js';
import { makeRandom } from './random.js';

const W = DESIGN.width;
const H = DESIGN.height;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---- shared text and shape helpers -----------------------------------------

export function spacedWidth(ctx, text, size, tracking, weight = 700, font = FONT) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  let total = 0;
  for (const ch of text) total += ctx.measureText(ch).width;
  ctx.restore();
  return total + tracking * Math.max(0, text.length - 1);
}

export function spacedText(ctx, text, x, y, o = {}) {
  const size = o.size ?? 16;
  const weight = o.weight ?? 700;
  const tracking = o.tracking ?? 0;
  const font = o.font ?? FONT;
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textBaseline = o.baseline ?? 'alphabetic';
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cx = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x;
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.blur ?? 18; }
  ctx.fillStyle = o.gradient ?? o.color ?? '#ffffff';
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.strokeWidth ?? 4;
    ctx.lineJoin = 'round';
  }
  for (let i = 0; i < chars.length; i += 1) {
    if (o.stroke) ctx.strokeText(chars[i], cx, y);
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
  ctx.restore();
  return total;
}

function glowText(ctx, text, x, y, o = {}) {
  const passes = o.passes ?? 2;
  for (let i = 0; i < passes; i += 1) {
    spacedText(ctx, text, x, y, {
      ...o, shadow: o.glow ?? '#8ff6ff', blur: (o.blur ?? 26) * (1 + i * 0.7),
      alpha: (o.alpha ?? 1) * (0.55 - i * 0.18),
    });
  }
  spacedText(ctx, text, x, y, { ...o, shadow: null });
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexPlate(ctx, x, y, w, h, cut = 12) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + h / 2);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h / 2);
  ctx.closePath();
}

// ---- static stage dressing -------------------------------------------------

let vignetteCache = null;
let scanPattern = null;

const TOWERS = (() => {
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

const DUST = (() => {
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

let backdropCache = null;

function paintBackdrop(ctx) {
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#060a14');
  base.addColorStop(0.55, '#080d19');
  base.addColorStop(0.78, '#0a1020');
  base.addColorStop(1, '#04060c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const fogC = ctx.createRadialGradient(300, 330, 20, 300, 330, 460);
  fogC.addColorStop(0, 'rgba(24,216,239,0.09)');
  fogC.addColorStop(1, 'rgba(24,216,239,0)');
  ctx.fillStyle = fogC;
  ctx.fillRect(0, 0, W, H);

  const fogM = ctx.createRadialGradient(660, 330, 20, 660, 330, 460);
  fogM.addColorStop(0, 'rgba(245,47,208,0.08)');
  fogM.addColorStop(1, 'rgba(245,47,208,0)');
  ctx.fillStyle = fogM;
  ctx.fillRect(0, 0, W, H);

  // distant skyline for depth
  for (const t of TOWERS) {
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

  // back-wall grid
  ctx.save();
  ctx.strokeStyle = 'rgba(120,200,255,0.055)';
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
  for (const [x, color] of [[92, '87,246,255'], [868, '255,123,242']]) {
    const g = ctx.createLinearGradient(x, 120, x, GROUND_Y);
    g.addColorStop(0, `rgba(${color},0)`);
    g.addColorStop(0.5, `rgba(${color},0.16)`);
    g.addColorStop(1, `rgba(${color},0.02)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - 2.5, 120, 5, GROUND_Y - 120);
    ctx.fillStyle = `rgba(${color},0.10)`;
    ctx.fillRect(x - 12, 120, 24, GROUND_Y - 120);
  }

  // floor
  const floor = ctx.createLinearGradient(0, GROUND_Y - 6, 0, H);
  floor.addColorStop(0, '#0b1424');
  floor.addColorStop(0.35, '#080d18');
  floor.addColorStop(1, '#04060c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y - 6, W, H - GROUND_Y + 6);

  // perspective floor grid
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.clip();
  ctx.lineWidth = 1;
  for (let i = -14; i <= 14; i += 1) {
    const bx = 480 + i * 74;
    ctx.strokeStyle = 'rgba(87,246,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(480 + i * 10, GROUND_Y - 20);
    ctx.lineTo(bx, H + 10);
    ctx.stroke();
  }
  for (let i = 1; i < 11; i += 1) {
    const y = GROUND_Y + Math.pow(i / 10, 1.75) * (H - GROUND_Y) * 1.06;
    ctx.strokeStyle = `rgba(120,220,255,${0.13 - i * 0.008})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // stage edge: a single bright neon line across the floor
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(87,246,255,0.05)');
  edge.addColorStop(0.2, 'rgba(87,246,255,0.55)');
  edge.addColorStop(0.5, 'rgba(235,255,255,0.9)');
  edge.addColorStop(0.8, 'rgba(255,123,242,0.55)');
  edge.addColorStop(1, 'rgba(255,123,242,0.05)');
  ctx.save();
  ctx.shadowColor = 'rgba(140,240,255,0.8)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = edge;
  ctx.fillRect(0, GROUND_Y - 1.5, W, 3);
  ctx.restore();

  // soft pool of light on the floor
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pool = ctx.createRadialGradient(480, GROUND_Y + 40, 10, 480, GROUND_Y + 40, 320);
  pool.addColorStop(0, 'rgba(70,150,220,0.10)');
  pool.addColorStop(1, 'rgba(70,150,220,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.restore();

}

function drawDust(ctx, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const d of DUST) {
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

function drawBackdrop(ctx, time) {
  if (!backdropCache) {
    backdropCache = document.createElement('canvas');
    backdropCache.width = Math.round(W * RENDER_SCALE);
    backdropCache.height = Math.round(H * RENDER_SCALE);
    const bctx = backdropCache.getContext('2d');
    bctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    paintBackdrop(bctx);
  }
  ctx.drawImage(backdropCache, 0, 0, W, H);
  drawDust(ctx, time);
}

// ---- fighters --------------------------------------------------------------

const BONES = [
  ['pelvis', 'chest'], ['chest', 'neck'], ['shoulderF', 'elbowF'], ['elbowF', 'handF'],
  ['shoulderB', 'elbowB'], ['elbowB', 'handB'], ['shoulderF', 'shoulderB'],
  ['hipF', 'kneeF'], ['kneeF', 'ankleF'], ['ankleF', 'toeF'],
  ['hipB', 'kneeB'], ['kneeB', 'ankleB'], ['ankleB', 'toeB'], ['hipF', 'hipB'],
];

function strokeBones(ctx, sk) {
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(sk[a].x, sk[a].y);
    ctx.lineTo(sk[b].x, sk[b].y);
    ctx.stroke();
  }
}

export function drawSkeleton(ctx, sk, pal, opts = {}) {
  const alpha = opts.alpha ?? 1;
  const flash = opts.flash ?? 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (opts.ghost) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 3;
    ctx.globalAlpha = alpha * 0.55;
    strokeBones(ctx, sk);
    ctx.restore();
    return;
  }

  // layered bloom: wide and faint, then tighter and hotter, no per-bone shadow blur
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = flash > 0.15 ? '#ffffff' : pal.core;
  ctx.globalAlpha = alpha * 0.09;
  ctx.lineWidth = 24;
  strokeBones(ctx, sk);

  ctx.globalAlpha = alpha * (0.18 + flash * 0.2);
  ctx.lineWidth = 12;
  strokeBones(ctx, sk);

  ctx.globalAlpha = alpha * (0.34 + flash * 0.3);
  ctx.lineWidth = 6.2;
  strokeBones(ctx, sk);

  // hot core
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = flash > 0.05 ? '#ffffff' : (pal.barA || '#eafcff');
  ctx.lineWidth = 3.1;
  strokeBones(ctx, sk);

  // joints
  ctx.fillStyle = flash > 0.05 ? '#ffffff' : pal.core;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 12;
  for (const key of ['elbowF', 'elbowB', 'kneeF', 'kneeB']) {
    ctx.beginPath();
    ctx.arc(sk[key].x, sk[key].y, 3.4, 0, TAU);
    ctx.fill();
  }
  for (const key of ['handF', 'handB']) {
    ctx.beginPath();
    ctx.arc(sk[key].x, sk[key].y, 5.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sk[key].x, sk[key].y, 2.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = pal.core;
  }

  // head: dark glass helmet with a bright visor
  const head = sk.head;
  ctx.beginPath();
  ctx.arc(head.x, head.y, sk.headR ?? 12, 0, TAU);
  ctx.fillStyle = 'rgba(4,7,14,0.88)';
  ctx.fill();
  ctx.strokeStyle = flash > 0.05 ? '#ffffff' : pal.core;
  ctx.lineWidth = 3.2;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 16;
  ctx.stroke();

  const face = sk.facing;
  ctx.beginPath();
  ctx.moveTo(head.x + face * 2, head.y - 2.5);
  ctx.lineTo(head.x + face * (sk.headR - 1.5), head.y - 4.5);
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 9;
  ctx.stroke();

  // chest core
  const chest = sk.chest;
  ctx.save();
  ctx.translate(chest.x, chest.y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 14;
  ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
  ctx.restore();

  ctx.restore();
}

export function drawFighter(ctx, f, opts = {}) {
  const pal = f.palette;
  const height = clamp(1 - (GROUND_Y - f.y) / 320, 0.25, 1);
  ctx.save();
  ctx.globalAlpha = 0.75 * height;
  const shadow = ctx.createRadialGradient(f.x, GROUND_Y + 4, 2, f.x, GROUND_Y + 4, 46 * height);
  shadow.addColorStop(0, 'rgba(0,0,0,0.7)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(f.x, GROUND_Y + 4, 48 * height, 9 * height, 0, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.2 * height;
  ctx.fillStyle = pal.mid;
  ctx.beginPath();
  ctx.ellipse(f.x, GROUND_Y + 4, 30 * height, 6 * height, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  if (f.state === 'block') {
    drawGuard(ctx, f);
  }

  drawSkeleton(ctx, f.skeleton, pal, { flash: f.flash, alpha: opts.alpha ?? 1 });

  if (f.state === 'ko') {
    drawKoStars(ctx, f);
  }
}

function drawGuard(ctx, f) {
  const sk = f.skeleton;
  const chest = sk.chest;
  const dir = sk.facing;
  const pulse = 0.5 + 0.5 * Math.sin(f.time * 14);
  const strength = 0.22 + f.guardFlash * 0.55 + pulse * 0.08;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(chest.x + dir * 26, chest.y + 6);
  ctx.strokeStyle = '#bfefff';
  ctx.shadowColor = '#57f6ff';
  ctx.shadowBlur = 18;
  ctx.globalAlpha = strength;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 30 + i * 7, -1.05, 1.05);
    ctx.stroke();
  }
  ctx.globalAlpha = strength * 0.25;
  ctx.fillStyle = '#57f6ff';
  ctx.beginPath();
  ctx.arc(0, 0, 40, -1.0, 1.0);
  ctx.fill();
  ctx.restore();
}

function drawKoStars(ctx, f) {
  const sk = f.skeleton;
  const cx = sk.head.x;
  const cy = sk.head.y - 30;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i += 1) {
    const a = f.time * 3.4 + (i * TAU) / 3;
    const x = cx + Math.cos(a) * 24;
    const y = cy + Math.sin(a) * 7;
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(a * 2);
    ctx.fillStyle = PALETTE.gold;
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ---- HUD -------------------------------------------------------------------

function healthPath(ctx, x, y, w, h, mirror) {
  ctx.beginPath();
  if (!mirror) {
    ctx.moveTo(x + 9, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 9, y + h);
    ctx.lineTo(x, y + h);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - 9, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + 9, y + h);
  }
  ctx.closePath();
}

function drawHealthBar(ctx, f, x, y, w, h, mirror) {
  const pal = f.palette;
  const ratio = clamp(f.health / RULES.maxHealth, 0, 1);
  const ghost = clamp(f.ghostHealth / RULES.maxHealth, 0, 1);
  const fillW = w * ratio;
  const gx = mirror ? x + w - fillW : x;
  const ghostW = w * ghost;

  ctx.save();
  // socket
  healthPath(ctx, x - 3, y - 3, w + 6, h + 6, mirror);
  ctx.fillStyle = 'rgba(2,4,9,0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,245,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  healthPath(ctx, x, y, w, h, mirror);
  ctx.save();
  ctx.clip();

  const track = ctx.createLinearGradient(0, y, 0, y + h);
  track.addColorStop(0, '#0b1626');
  track.addColorStop(1, '#050a13');
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);

  // lagging damage ghost, then the live bar on top
  ctx.fillStyle = 'rgba(255,116,138,0.7)';
  if (!mirror) ctx.fillRect(x, y, ghostW, h);
  else ctx.fillRect(x + w - ghostW, y, ghostW, h);

  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, pal.barB);
  grad.addColorStop(0.3, pal.barB);
  grad.addColorStop(0.78, pal.mid);
  grad.addColorStop(1, pal.barC);
  ctx.fillStyle = grad;
  ctx.fillRect(gx, y, fillW, h);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(gx, y + 1, fillW, 1.6);

  // volume: bright top edge, dark bottom, faint moving shine
  const gloss = ctx.createLinearGradient(0, y, 0, y + h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.26)');
  gloss.addColorStop(0.3, 'rgba(255,255,255,0.04)');
  gloss.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = gloss;
  ctx.fillRect(gx, y, fillW, h);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let i = 1; i < 5; i += 1) ctx.fillRect(x + (w * i) / 5, y, 1.4, h);

  // leading edge highlight
  if (ratio > 0.01 && ratio < 0.995) {
    const ex = mirror ? gx - 1 : gx + fillW - 1;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.fillRect(ex, y, 2, h);
  }

  if (f.flash > 0.02) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(f.flash, 0, 1) * 0.75})`;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();

  healthPath(ctx, x, y, w, h, mirror);
  const low = ratio < 0.25;
  ctx.strokeStyle = low
    ? `rgba(255,77,109,${0.6 + 0.3 * Math.sin(performance.now() / 140)})`
    : 'rgba(220,248,255,0.62)';
  ctx.lineWidth = 1.8;
  ctx.shadowColor = low ? '#ff2d55' : pal.core;
  ctx.shadowBlur = 9;
  ctx.stroke();
  ctx.restore();

  spacedText(ctx, f.palette.tag + ' // ' + f.palette.alias, mirror ? x + w : x, y - 10, {
    size: 14, weight: 800, tracking: 2.6, align: mirror ? 'right' : 'left',
    color: pal.core, shadow: pal.core, blur: 10,
  });
}

function drawPips(ctx, world) {
  const [p1, p2] = world.fighters;
  const draw = (x, y, filled, pal, dir) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    if (filled) {
      ctx.fillStyle = pal.core;
      ctx.shadowColor = pal.core;
      ctx.shadowBlur = 14;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2.5, -2.5, 5, 5);
    } else {
      ctx.strokeStyle = `rgba(${pal.rgb},0.5)`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-5.5, -5.5, 11, 11);
    }
    ctx.restore();
  };
  for (let i = 0; i < RULES.winsNeeded; i += 1) {
    draw(396 - i * 19, 72, world.wins[0] > i, p1.palette, -1);
    draw(564 + i * 19, 72, world.wins[1] > i, p2.palette, 1);
  }
}

function drawTimer(ctx, world) {
  const x = 428, y = 14, w = 104, h = 68;
  ctx.save();
  hexPlate(ctx, x, y, w, h, 13);
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, 'rgba(16,24,40,0.96)');
  bg.addColorStop(1, 'rgba(6,10,18,0.96)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,255,0.4)';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = 'rgba(120,240,255,0.55)';
  ctx.shadowBlur = 14;
  ctx.stroke();
  ctx.restore();

  const seconds = Math.ceil(world.timer);
  const danger = seconds <= 10 && world.mode !== 'title';
  const color = danger ? '#ff5d7a' : '#eafcff';
  spacedText(ctx, String(seconds).padStart(2, '0'), 480, 56, {
    size: 36, weight: 800, font: FONT_MONO, align: 'center', color,
    shadow: danger ? '#ff2d55' : '#57f6ff', blur: 16,
  });
  spacedText(ctx, 'ROUND ' + world.round, 480, 74, {
    size: 9, weight: 700, tracking: 2.2, align: 'center', color: 'rgba(180,220,240,0.75)',
  });
}

function drawCombo(ctx, f) {
  if (f.combo < 2 || f.comboTimer <= 0) return;
  const pop = 1 + Math.max(0, f.comboTimer - (RULES.comboWindow - 0.12)) * 2.2;
  const x = clamp(f.x, 90, 870);
  const y = 158;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(f.facing * -0.04);
  ctx.scale(pop, pop);
  ctx.globalAlpha = clamp(f.comboTimer * 3, 0, 1);
  spacedText(ctx, '×' + f.combo, 0, 0, {
    size: 44, weight: 800, align: 'center', color: '#ffffff',
    shadow: f.palette.core, blur: 20, stroke: 'rgba(4,7,14,0.9)', strokeWidth: 6,
  });
  spacedText(ctx, 'COMBO', 0, 18, {
    size: 10, weight: 700, tracking: 3.4, align: 'center', color: '#ffffff',
  });
  ctx.restore();
}

function drawHUD(ctx, world) {
  const [p1, p2] = world.fighters;
  drawHealthBar(ctx, p1, 44, 32, 356, 22, false);
  drawHealthBar(ctx, p2, 560, 32, 356, 22, true);
  drawTimer(ctx, world);
  drawPips(ctx, world);
  drawCombo(ctx, p1);
  drawCombo(ctx, p2);
}

// ---- overlays --------------------------------------------------------------

function drawIntro(ctx, world) {
  const t = world.modeTime;
  let title = '';
  let alpha = 0;
  if (world.mode === 'intro' && t < 0.86) {
    title = 'ROUND ' + world.round;
    alpha = clamp(t * 5, 0, 1) * clamp((0.86 - t) * 8, 0, 1);
  } else if (world.mode === 'intro' || world.fightFlash > 0) {
    title = 'FIGHT!';
    alpha = world.mode === 'intro' ? clamp((t - 0.86) * 7, 0, 1) : clamp(world.fightFlash / 0.55, 0, 1);
  }
  if (!title) return;

  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.45)';
  ctx.fillRect(0, 236, W, 84);
  ctx.fillStyle = 'rgba(3,5,10,0.18)';
  ctx.fillRect(0, 212, W, 132);
  ctx.restore();

  const scale = 1 + (1 - alpha) * 0.16;
  ctx.save();
  ctx.translate(480, 282);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(-200, 0, 200, 0);
  grad.addColorStop(0, '#dffbff');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(1, '#ffd9fa');
  glowText(ctx, title, 0, 0, {
    size: 62, weight: 800, tracking: 8, align: 'center', gradient: grad,
    glow: title === 'FIGHT!' ? '#ffd166' : '#57f6ff', blur: 30, alpha: 1,
  });
  ctx.restore();

  spacedText(ctx, title === 'FIGHT!' ? 'BEST OF THREE' : 'READY', 480, 318, {
    size: 10, weight: 700, tracking: 4, align: 'center', color: 'rgba(200,235,255,0.7)', alpha,
  });
}

function drawKO(ctx, world) {
  if (world.mode !== 'ko') return;
  const t = world.koTime;
  const alpha = clamp(t * 6, 0, 1);
  const pal = world.koWinner ? world.koWinner.palette : PALETTE.gold;
  const scale = 1 + Math.max(0, 0.22 - t) * 2.2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(3,5,10,0.34)';
  ctx.fillRect(0, 0, W, H);

  const band = ctx.createLinearGradient(0, 0, W, 0);
  band.addColorStop(0, 'rgba(3,5,10,0)');
  band.addColorStop(0.5, 'rgba(3,5,10,0.9)');
  band.addColorStop(1, 'rgba(3,5,10,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 112, W, 190);
  ctx.strokeStyle = `rgba(${pal.rgb},0.45)`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 120); ctx.lineTo(840, 120);
  ctx.moveTo(120, 296); ctx.lineTo(840, 296);
  ctx.stroke();
  ctx.restore();

  // bring the two fighters back above the scrim: the knockout stays the subject
  const koOrder = world.koWinner
    ? [world.koLoser, world.koWinner]
    : world.fighters;
  for (const f of koOrder) if (f) drawFighter(ctx, f);

  ctx.save();
  ctx.translate(480, 243);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  const grad = ctx.createLinearGradient(-260, -60, 260, 40);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, pal.barA);
  grad.addColorStop(1, pal.core);
  if (world.koTitle === 'K.O.') {
    spacedText(ctx, 'K.O.', -4, 0, { size: 124, weight: 800, tracking: 6, align: 'center', color: 'rgba(87,246,255,0.45)' });
    spacedText(ctx, 'K.O.', 4, 0, { size: 124, weight: 800, tracking: 6, align: 'center', color: 'rgba(255,123,242,0.45)' });
  }
  glowText(ctx, world.koTitle, 0, 0, {
    size: world.koTitle === 'TIME UP' ? 82 : 124, weight: 800, tracking: 6, align: 'center',
    gradient: grad, glow: pal.core, blur: 30,
  });
  ctx.restore();

  spacedText(ctx, world.koSub || 'ROUND OVER', 480, 318, {
    size: 14, weight: 700, tracking: 3.6, align: 'center',
    color: '#dff6ff', shadow: pal.core, blur: 10, alpha,
  });

  // round score
  const [a, b] = world.wins;
  spacedText(ctx, `${a}  —  ${b}`, 480, 350, {
    size: 20, weight: 800, tracking: 6, align: 'center', color: 'rgba(230,248,255,0.9)', alpha,
  });
}

function drawWin(ctx, world) {
  if (world.mode !== 'matchEnd') return;
  const winner = world.fighters[world.matchWinner];
  const pal = winner.palette;
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.5)';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(480, 260, 30, 480, 260, 420);
  glow.addColorStop(0, `rgba(${pal.rgb},0.18)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // winner and loser above the scrim, so the victory portrait reads clearly
  drawFighter(ctx, world.fighters[1 - world.matchWinner]);
  drawFighter(ctx, winner);

  spacedText(ctx, 'MATCH COMPLETE', 480, 158, {
    size: 12, weight: 700, tracking: 7, align: 'center', color: 'rgba(190,225,245,0.75)',
  });

  const grad = ctx.createLinearGradient(160, 0, 800, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, pal.barA);
  grad.addColorStop(0.7, pal.core);
  grad.addColorStop(1, pal.mid);
  glowText(ctx, winner.palette.name + ' WINS', 480, 238, {
    size: 64, weight: 800, tracking: 4, align: 'center', gradient: grad,
    glow: pal.core, blur: 32,
  });

  spacedText(ctx, `${world.wins[0]}  —  ${world.wins[1]}`, 480, 306, {
    size: 44, weight: 800, tracking: 8, align: 'center', color: '#eafcff',
    shadow: pal.core, blur: 18,
  });
  spacedText(ctx, 'BEST OF THREE', 480, 328, {
    size: 9, weight: 700, tracking: 4, align: 'center', color: 'rgba(170,205,225,0.65)',
  });

  spacedText(ctx, `MAX COMBO ${winner.maxCombo}   ·   DAMAGE ${winner.damageDealt}   ·   HITS ${world.stats.hits[winner.index]}`, 480, 368, {
    size: 12, weight: 700, tracking: 1.6, align: 'center', color: 'rgba(205,232,248,0.85)',
  });

  const pulse = 0.62 + 0.38 * Math.sin(performance.now() / 320);
  spacedText(ctx, 'PRESS  R  FOR REMATCH', 480, 430, {
    size: 25, weight: 800, tracking: 4, align: 'center', color: '#ffffff',
    shadow: pal.core, blur: 20, alpha: 0.78 + pulse * 0.22,
  });
  spacedText(ctx, 'ESC  —  TITLE SCREEN', 480, 462, {
    size: 12, weight: 700, tracking: 3, align: 'center', color: 'rgba(180,215,235,0.7)',
  });
}

function drawPause(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  glowText(ctx, 'PAUSED', 480, 214, {
    size: 58, weight: 800, tracking: 10, align: 'center', color: '#eafcff', glow: '#57f6ff', blur: 30,
  });
  spacedText(ctx, 'ESC  RESUME      R  RESTART      Q  TITLE', 480, 268, {
    size: 13, weight: 700, tracking: 2.6, align: 'center', color: 'rgba(200,232,248,0.9)',
  });

  const rows = [
    ['P1', 'A / D move   W jump   S block   F jab   G heavy   H kick'],
    ['P2', '← / → move   ↑ jump   ↓ block   J jab   K heavy   L kick'],
    ['', 'Double-tap ← or → to dash. First to two rounds wins.'],
  ];
  ctx.save();
  roundRect(ctx, 150, 304, 660, 118, 10);
  ctx.fillStyle = 'rgba(10,16,28,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,220,255,0.28)';
  ctx.stroke();
  ctx.restore();
  rows.forEach(([tag, text], i) => {
    const y = 336 + i * 28;
    if (tag) {
      spacedText(ctx, tag, 180, y, {
        size: 13, weight: 800, tracking: 2, color: tag === 'P1' ? PALETTE.p1.core : PALETTE.p2.core,
        shadow: tag === 'P1' ? PALETTE.p1.core : PALETTE.p2.core, blur: 8,
      });
    }
    spacedText(ctx, text, 238, y, {
      size: 12, weight: 600, tracking: 0.4, color: 'rgba(220,240,252,0.9)',
    });
  });
}

// ---- title screen ----------------------------------------------------------

function keycap(ctx, x, y, label, color, width = 22) {
  ctx.save();
  roundRect(ctx, x, y - 12, width, 17, 3);
  ctx.fillStyle = 'rgba(18,28,44,0.95)';
  ctx.fill();
  ctx.strokeStyle = `rgba(${color},0.7)`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#eafcff';
  ctx.font = `700 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y - 3);
  ctx.restore();
}

function controlCard(ctx, x, y, w, h, pal, title, rows) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = 'rgba(6,10,18,0.82)';
  ctx.fill();
  ctx.strokeStyle = `rgba(${pal.rgb},0.35)`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const accent = ctx.createLinearGradient(x, 0, x + w, 0);
  accent.addColorStop(0, `rgba(${pal.rgb},0.85)`);
  accent.addColorStop(1, `rgba(${pal.rgb},0.1)`);
  ctx.fillStyle = accent;
  ctx.fillRect(x + 10, y - 1, w - 20, 2);
  ctx.restore();

  spacedText(ctx, title, x + 14, y + 22, {
    size: 14, weight: 800, tracking: 2.6, color: pal.core, shadow: pal.core, blur: 8,
  });
  spacedText(ctx, pal.alias, x + w - 14, y + 22, {
    size: 9, weight: 700, tracking: 2, align: 'right', color: `rgba(${pal.rgb},0.6)`,
  });

  rows.forEach((row, i) => {
    const ry = y + 48 + i * 19;
    let kx = x + 14;
    for (const key of row.keys) {
      const kw = key.length > 1 ? 30 : 20;
      keycap(ctx, kx, ry, key, pal.rgb, kw);
      kx += kw + 4;
    }
    spacedText(ctx, row.label, x + 84, ry - 1, {
      size: 11.5, weight: 700, tracking: 1.2, color: 'rgba(220,242,252,0.92)',
    });
  });
}

function drawTitle(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,6,12,0.4)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // VS emblem between the two fighters
  ctx.save();
  ctx.globalAlpha = 0.85;
  const ring = ctx.createRadialGradient(480, 306, 4, 480, 306, 74);
  ring.addColorStop(0, 'rgba(180,240,255,0.22)');
  ring.addColorStop(1, 'rgba(180,240,255,0)');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(480, 306, 74, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,250,255,0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(480, 306, 46, 0, TAU);
  ctx.stroke();
  ctx.restore();
  glowText(ctx, 'VS', 480, 322, {
    size: 36, weight: 800, tracking: 2, align: 'center', color: 'rgba(235,252,255,0.9)',
    glow: '#9fe8ff', blur: 18,
  });

  const grad = ctx.createLinearGradient(190, 0, 770, 0);
  grad.addColorStop(0, PALETTE.p1.core);
  grad.addColorStop(0.34, '#f2ffff');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(0.66, '#fff2fe');
  grad.addColorStop(1, PALETTE.p2.core);
  glowText(ctx, 'NEON CLASH', 480, 168, {
    size: 88, weight: 800, tracking: 5, align: 'center', gradient: grad,
    glow: '#9fe8ff', blur: 34, passes: 2,
  });

  spacedText(ctx, 'T W O - P L A Y E R   F I G H T I N G', 480, 198, {
    size: 13, weight: 700, tracking: 3.2, align: 'center', color: 'rgba(200,232,248,0.8)',
  });

  controlCard(ctx, 20, 262, 226, 176, PALETTE.p1, 'PLAYER 1', [
    { keys: ['A', 'D'], label: 'MOVE' },
    { keys: ['W'], label: 'JUMP' },
    { keys: ['S'], label: 'BLOCK' },
    { keys: ['F'], label: 'JAB  ·  FAST' },
    { keys: ['G'], label: 'HEAVY  ·  HARD' },
    { keys: ['H'], label: 'KICK  ·  LONG' },
  ]);
  controlCard(ctx, 714, 262, 226, 176, PALETTE.p2, 'PLAYER 2', [
    { keys: ['←', '→'], label: 'MOVE' },
    { keys: ['↑'], label: 'JUMP' },
    { keys: ['↓'], label: 'BLOCK' },
    { keys: ['J'], label: 'JAB  ·  FAST' },
    { keys: ['K'], label: 'HEAVY  ·  HARD' },
    { keys: ['L'], label: 'KICK  ·  LONG' },
  ]);

  spacedText(ctx, 'BEST OF THREE  ·  60 SECOND ROUNDS  ·  DOUBLE-TAP TO DASH', 480, 480, {
    size: 10, weight: 700, tracking: 2.4, align: 'center', color: 'rgba(185,220,240,0.78)',
  });

  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 330);
  glowText(ctx, 'PRESS ENTER TO FIGHT', 480, 506, {
    size: 26, weight: 800, tracking: 4, align: 'center', color: '#ffffff',
    glow: '#ffd166', blur: 26, alpha: 0.55 + pulse * 0.45,
  });
  spacedText(ctx, 'ESC PAUSE   ·   R RESTART', 480, 528, {
    size: 9, weight: 600, tracking: 2, align: 'center', color: 'rgba(160,195,215,0.55)',
  });
}

// ---- frame -----------------------------------------------------------------

export function render(ctx, world, ui = {}) {
  drawBackdrop(ctx, world.time);

  const shake = world.fx.shakeAmount;
  ctx.save();
  if (shake > 0.2) {
    const a = Math.random() * TAU;
    ctx.translate(Math.cos(a) * shake, Math.sin(a) * shake * 0.8);
  }

  for (const ghost of world.fx.ghosts) {
    ctx.save();
    ctx.globalAlpha = (ghost.life / ghost.max) * 0.4;
    drawSkeleton(ctx, ghost.skeleton, { core: ghost.color, rgb: ghost.rgb }, { ghost: true });
    ctx.restore();
  }

  const [p1, p2] = world.fighters;
  const order = p1.y <= p2.y ? [p1, p2] : [p2, p1];
  for (const f of order) drawFighter(ctx, f);

  world.fx.draw(ctx);
  ctx.restore();

  // vignette above the arena, below the HUD
  if (!vignetteCache) {
    vignetteCache = document.createElement('canvas');
    vignetteCache.width = Math.round(W * RENDER_SCALE);
    vignetteCache.height = Math.round(H * RENDER_SCALE);
    const vctx = vignetteCache.getContext('2d');
    vctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    const vignette = vctx.createRadialGradient(480, 280, 210, 480, 280, 560);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2,4,8,0.6)');
    vctx.fillStyle = vignette;
    vctx.fillRect(0, 0, W, H);
  }
  ctx.drawImage(vignetteCache, 0, 0, W, H);

  if (world.fx.flash > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${world.fx.flashColor},${world.fx.flash})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  drawHUD(ctx, world);

  if (world.mode === 'title') drawTitle(ctx, world);
  drawIntro(ctx, world);
  drawKO(ctx, world);
  drawWin(ctx, world);
  if (ui.paused) drawPause(ctx, world);

  // scanlines, very light
  if (!scanPattern) {
    const strip = document.createElement('canvas');
    strip.width = 4; strip.height = 4;
    const sctx = strip.getContext('2d');
    sctx.fillStyle = 'rgba(255,255,255,0.02)';
    sctx.fillRect(0, 0, 4, 1);
    scanPattern = ctx.createPattern(strip, 'repeat');
  }
  ctx.fillStyle = scanPattern;
  ctx.fillRect(0, 0, W, H);
}

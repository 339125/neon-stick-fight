// render.js - every pixel: the two painted arenas (stage.js), procedural
// stick-fighters, the HUD with health and super meters, the overdrive
// cinematic, KO/win/pause overlays and the title screen.

import { DESIGN, GROUND_Y, PALETTE, FONT, FONT_MONO, RULES, RENDER_SCALE, STAGES } from './config.js';
import { drawStage } from './stage.js';

const W = DESIGN.width;
const H = DESIGN.height;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---- shared text and shape helpers -----------------------------------------

export function spacedWidth(ctx, text, size, tracking, weight = 700, font = FONT) {
  ctx.save();
  ctx.font = weight + ' ' + size + 'px ' + font;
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
  ctx.font = weight + ' ' + size + 'px ' + font;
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

  if (f.state === 'block') drawGuard(ctx, f);
  if (f.state === 'super') drawAura(ctx, f);

  drawSkeleton(ctx, f.skeleton, pal, { flash: f.flash, alpha: opts.alpha ?? 1 });

  if (f.state === 'ko') drawKoStars(ctx, f);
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

// The overdrive aura: a rising ring column and a hot floor disc.
function drawAura(ctx, f) {
  const pal = f.palette;
  const pulse = 0.5 + 0.5 * Math.sin(f.time * 22);
  const cx = f.x;
  const cy = f.y - 96;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 96);
  glow.addColorStop(0, 'rgba(' + pal.rgb + ',' + (0.22 + pulse * 0.14).toFixed(3) + ')');
  glow.addColorStop(0.6, 'rgba(' + pal.rgb + ',0.07)');
  glow.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 96, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = pal.barA;
  ctx.globalAlpha = 0.35 + pulse * 0.3;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const r = 44 + i * 16 + ((f.time * 60) % 16);
    ctx.beginPath();
    ctx.ellipse(cx, f.y - 6, r, r * 0.24, 0, 0, TAU);
    ctx.stroke();
  }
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

  const gloss = ctx.createLinearGradient(0, y, 0, y + h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.26)');
  gloss.addColorStop(0.3, 'rgba(255,255,255,0.04)');
  gloss.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = gloss;
  ctx.fillRect(gx, y, fillW, h);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let i = 1; i < 5; i += 1) ctx.fillRect(x + (w * i) / 5, y, 1.4, h);

  if (ratio > 0.01 && ratio < 0.995) {
    const ex = mirror ? gx - 1 : gx + fillW - 1;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.fillRect(ex, y, 2, h);
  }

  if (f.flash > 0.02) {
    ctx.fillStyle = 'rgba(255,255,255,' + (clamp(f.flash, 0, 1) * 0.75).toFixed(3) + ')';
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();

  healthPath(ctx, x, y, w, h, mirror);
  const low = ratio < 0.25;
  ctx.strokeStyle = low
    ? 'rgba(255,77,109,' + (0.6 + 0.3 * Math.sin(performance.now() / 140)).toFixed(3) + ')'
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

// Super meter: a slim segmented strip under each health bar. Full reads READY.
function drawSuperMeter(ctx, f, x, y, w, mirror) {
  const pal = f.palette;
  const ratio = clamp(f.meter / RULES.meterMax, 0, 1);
  const ready = f.superReady;
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 150);
  const h = 7;

  ctx.save();
  ctx.fillStyle = 'rgba(2,4,9,0.9)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = 'rgba(10,18,30,0.95)';
  ctx.fillRect(x, y, w, h + 0.5);

  const fillW = w * ratio;
  const fx0 = mirror ? x + w - fillW : x;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, ready ? '#ffffff' : pal.barA);
  grad.addColorStop(0.5, ready ? pal.core : pal.barB);
  grad.addColorStop(1, ready ? pal.core : pal.barC);
  ctx.fillStyle = grad;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = ready ? 12 + pulse * 12 : 4;
  ctx.fillRect(fx0, y, fillW, h);

  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 1; i < 10; i += 1) ctx.fillRect(x + (w * i) / 10, y, 1, h);

  if (ready) {
    ctx.globalAlpha = 0.25 + pulse * 0.25;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();

  const label = ready ? 'SUPER READY' : 'SUPER ' + Math.round(ratio * 100);
  spacedText(ctx, label, mirror ? x + w : x, y + 18, {
    size: 9, weight: 800, tracking: 1.8, align: mirror ? 'right' : 'left',
    color: ready ? '#ffffff' : 'rgba(' + pal.rgb + ',0.75)',
    shadow: ready ? pal.core : null, blur: 8,
  });
}

function drawPips(ctx, world) {
  const [p1, p2] = world.fighters;
  const draw = (x, y, filled, pal) => {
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
      ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-5.5, -5.5, 11, 11);
    }
    ctx.restore();
  };
  for (let i = 0; i < RULES.winsNeeded; i += 1) {
    draw(396 - i * 19, 72, world.wins[0] > i, p1.palette);
    draw(564 + i * 19, 72, world.wins[1] > i, p2.palette);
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

function drawStageTag(ctx, world) {
  if (world.mode === 'title' || world.mode === 'matchEnd') return;
  const info = STAGES[world.stage] || STAGES[0];
  ctx.save();
  ctx.globalAlpha = 0.75;
  spacedText(ctx, info.tag + '  //  ' + info.name, 480, 96, {
    size: 8, weight: 700, tracking: 2.6, align: 'center', color: 'rgba(190,225,245,0.6)',
  });
  ctx.restore();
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
  if (f.juggle >= 2 && f.juggleTimer > 0) {
    spacedText(ctx, 'AIR ×' + f.juggle, 0, 38, {
      size: 12, weight: 800, tracking: 2.4, align: 'center', color: PALETTE.gold,
      shadow: PALETTE.gold, blur: 8,
    });
  }
  ctx.restore();
}

function drawHUD(ctx, world) {
  const [p1, p2] = world.fighters;
  drawHealthBar(ctx, p1, 44, 32, 356, 22, false);
  drawHealthBar(ctx, p2, 560, 32, 356, 22, true);
  drawSuperMeter(ctx, p1, 44, 60, 300, false);
  drawSuperMeter(ctx, p2, 616, 60, 300, true);
  drawTimer(ctx, world);
  drawPips(ctx, world);
  drawStageTag(ctx, world);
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

// The overdrive cinematic: letterbox, a colour wash and the hero's name.
function drawSuperCinematic(ctx, world) {
  if (world.mode !== 'super') return;
  const hero = world.superHero;
  if (!hero) return;
  const pal = hero.palette;
  const t = clamp(world.superTime / RULES.superFreeze, 0, 1);
  const inBar = clamp(world.modeTime * 7, 0, 1);
  const barH = 46 * inBar;

  ctx.save();
  ctx.fillStyle = 'rgba(2,3,8,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // diagonal speed lines behind the hero
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.22)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i += 1) {
    const y = 60 + i * 27;
    const off = (world.time * 900 + i * 90) % 260;
    ctx.globalAlpha = 0.10 + 0.18 * (i % 3) / 2;
    ctx.beginPath();
    ctx.moveTo(off - 120, y);
    ctx.lineTo(off + 120, y - 26);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(3,4,9,0.94)';
  ctx.fillRect(0, 0, W, barH);
  ctx.fillRect(0, H - barH, W, barH);
  ctx.fillStyle = 'rgba(' + pal.rgb + ',0.8)';
  ctx.fillRect(0, barH - 1.5, W, 1.5);
  ctx.fillRect(0, H - barH, W, 1.5);
  ctx.restore();

  const fade = clamp((0.9 - t) * 3, 0, 1) * clamp(t * 6, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  glowText(ctx, pal.alias + ' OVERDRIVE', 480, 246, {
    size: 54, weight: 800, tracking: 7, align: 'center', color: '#ffffff',
    glow: pal.core, blur: 34,
  });
  spacedText(ctx, 'FULL METER  ·  UNBLOCKABLE RUSH', 480, 276, {
    size: 10, weight: 700, tracking: 4, align: 'center', color: 'rgba(225,245,255,0.8)',
  });
  ctx.restore();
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
  ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 120); ctx.lineTo(840, 120);
  ctx.moveTo(120, 296); ctx.lineTo(840, 296);
  ctx.stroke();
  ctx.restore();

  const koOrder = world.koWinner ? [world.koLoser, world.koWinner] : world.fighters;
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

  const [a, b] = world.wins;
  spacedText(ctx, a + '  —  ' + b, 480, 350, {
    size: 20, weight: 800, tracking: 6, align: 'center', color: 'rgba(230,248,255,0.9)', alpha,
  });
}

// A framed still of the last hit, rebuilt from the stored skeletons.
function drawReplay(ctx, world, x, y, w, h) {
  const hit = world.lastHit;
  if (!hit) return;
  const pal = hit.attacker === 0 ? PALETTE.p1 : PALETTE.p2;
  const defPal = hit.attacker === 0 ? PALETTE.p2 : PALETTE.p1;

  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(6,10,18,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 7);
  ctx.clip();

  // play the stored buffer back: 1.15s of the finish, then a short hold
  const seconds = 1.15;
  const loop = (performance.now() / 1000 % (seconds + 0.7)) / seconds;
  const k = Math.min(1, loop);
  const frame = world.replay.sample(hit.time, k, seconds);
  const ax = frame ? frame.ax : hit.x;
  const bx = frame ? frame.bx : hit.x + 60;
  const feet = frame ? Math.max(frame.ay, frame.by) : hit.y + 100;
  ctx.translate(x + w / 2, y + h / 2 + 10);
  ctx.scale(0.46, 0.46);
  ctx.translate(-(ax + bx) / 2, -(feet - 104));
  if (frame) {
    drawSkeleton(ctx, frame.b, defPal, { alpha: 0.8, flash: k > 0.93 ? 0.45 : 0 });
    drawSkeleton(ctx, frame.a, pal, { alpha: 0.95 });
  } else {
    drawSkeleton(ctx, hit.defenderSkeleton, defPal, { alpha: 0.8, flash: 0.2 });
    drawSkeleton(ctx, hit.attackerSkeleton, pal, { alpha: 0.95 });
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 12, y + h - 9, w - 24, 2);
  ctx.fillStyle = 'rgba(' + pal.rgb + ',0.9)';
  ctx.fillRect(x + 12, y + h - 9, (w - 24) * k, 2);
  ctx.restore();

  spacedText(ctx, 'REPLAY', x + 10, y + 14, {
    size: 8, weight: 800, tracking: 2.4, color: 'rgba(200,228,245,0.7)',
  });
  const tags = [hit.label, hit.damage + ' DMG', hit.combo + ' HIT'];
  if (hit.wall) tags.push('WALL');
  spacedText(ctx, tags.join('  ·  '), x + w - 10, y + 14, {
    size: 8, weight: 800, tracking: 1.6, align: 'right', color: pal.core,
  });
  ctx.restore();
}

function drawWin(ctx, world) {
  if (world.mode !== 'matchEnd') return;
  const winner = world.fighters[world.matchWinner];
  const pal = winner.palette;
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.7)';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(480, 240, 30, 480, 240, 420);
  glow.addColorStop(0, 'rgba(' + pal.rgb + ',0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  drawFighter(ctx, world.fighters[1 - world.matchWinner]);
  drawFighter(ctx, winner);

  spacedText(ctx, 'MATCH COMPLETE', 480, 100, {
    size: 12, weight: 700, tracking: 7, align: 'center', color: 'rgba(190,225,245,0.75)',
  });

  const grad = ctx.createLinearGradient(160, 0, 800, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, pal.barA);
  grad.addColorStop(0.7, pal.core);
  grad.addColorStop(1, pal.mid);
  glowText(ctx, winner.palette.name + ' WINS', 480, 158, {
    size: 52, weight: 800, tracking: 4, align: 'center', gradient: grad,
    glow: pal.core, blur: 32,
  });

  spacedText(ctx, world.wins[0] + '  —  ' + world.wins[1], 480, 198, {
    size: 34, weight: 800, tracking: 8, align: 'center', color: '#eafcff',
    shadow: pal.core, blur: 18,
  });
  spacedText(ctx, 'BEST OF THREE', 480, 216, {
    size: 9, weight: 700, tracking: 4, align: 'center', color: 'rgba(170,205,225,0.65)',
  });

  const s = world.compileStats();
  const line = (st) => 'DMG ' + st.damage + '  ·  HITS ' + st.hits + '  ·  COMBO ' + st.maxCombo
    + '  ·  SUPER ' + st.supers + '  ·  THROW ' + st.throws + '  ·  JUGGLE ' + st.juggles;
  spacedText(ctx, line(s[0]), 480, 246, {
    size: 11, weight: 700, tracking: 1.2, align: 'center', color: PALETTE.p1.core,
  });
  spacedText(ctx, line(s[1]), 480, 264, {
    size: 11, weight: 700, tracking: 1.2, align: 'center', color: PALETTE.p2.core,
  });

  drawReplay(ctx, world, 330, 282, 300, 122);

  const pulse = 0.62 + 0.38 * Math.sin(performance.now() / 320);
  spacedText(ctx, 'PRESS  R  FOR REMATCH', 480, 432, {
    size: 24, weight: 800, tracking: 4, align: 'center', color: '#ffffff',
    shadow: pal.core, blur: 20, alpha: 0.78 + pulse * 0.22,
  });
  spacedText(ctx, 'ESC  —  TITLE SCREEN', 480, 458, {
    size: 11, weight: 700, tracking: 3, align: 'center', color: 'rgba(180,215,235,0.7)',
  });
}

function drawPause(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,10,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  glowText(ctx, 'PAUSED', 480, 186, {
    size: 54, weight: 800, tracking: 10, align: 'center', color: '#eafcff', glow: '#57f6ff', blur: 30,
  });
  spacedText(ctx, 'ESC RESUME    R RESTART    Q TITLE    M SOUND', 480, 226, {
    size: 12, weight: 700, tracking: 2.2, align: 'center', color: 'rgba(200,232,248,0.9)',
  });

  const rows = [
    ['P1', 'A / D move   W jump   S block   F jab   G heavy   H kick   U super'],
    ['P2', '← / → move   ↑ jump   ↓ block   J jab   K heavy   L kick   I super'],
    ['', 'DOWN + HEAVY throws. Double-tap ← or → to dash. Launch a body into a wall for a bounce.'],
    ['', 'First to two rounds wins. Sound is ' + (world.settings.muted ? 'OFF' : 'ON') + '.'],
  ];
  ctx.save();
  roundRect(ctx, 96, 256, 768, 146, 10);
  ctx.fillStyle = 'rgba(10,16,28,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,220,255,0.28)';
  ctx.stroke();
  ctx.restore();
  rows.forEach(([tag, text], i) => {
    const y = 288 + i * 28;
    if (tag) {
      spacedText(ctx, tag, 126, y, {
        size: 13, weight: 800, tracking: 2, color: tag === 'P1' ? PALETTE.p1.core : PALETTE.p2.core,
        shadow: tag === 'P1' ? PALETTE.p1.core : PALETTE.p2.core, blur: 8,
      });
    }
    spacedText(ctx, text, 178, y, {
      size: 11.5, weight: 600, tracking: 0.4, color: 'rgba(220,240,252,0.9)',
    });
  });
}

// ---- title screen ----------------------------------------------------------

function keycap(ctx, x, y, label, color, width = 22) {
  ctx.save();
  roundRect(ctx, x, y - 12, width, 17, 3);
  ctx.fillStyle = 'rgba(18,28,44,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(' + color + ',0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#eafcff';
  ctx.font = '700 10px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y - 3);
  ctx.restore();
}

function controlCard(ctx, x, y, w, h, pal, title, rows) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = 'rgba(6,10,18,0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const accent = ctx.createLinearGradient(x, 0, x + w, 0);
  accent.addColorStop(0, 'rgba(' + pal.rgb + ',0.85)');
  accent.addColorStop(1, 'rgba(' + pal.rgb + ',0.1)');
  ctx.fillStyle = accent;
  ctx.fillRect(x + 10, y - 1, w - 20, 2);
  ctx.restore();

  spacedText(ctx, title, x + 14, y + 22, {
    size: 14, weight: 800, tracking: 2.6, color: pal.core, shadow: pal.core, blur: 8,
  });
  spacedText(ctx, pal.alias, x + w - 14, y + 22, {
    size: 9, weight: 700, tracking: 2, align: 'right', color: 'rgba(' + pal.rgb + ',0.6)',
  });

  rows.forEach((row, i) => {
    const ry = y + 46 + i * 20;
    let kx = x + 14;
    for (const key of row.keys) {
      const kw = key.length > 1 ? 30 : 20;
      keycap(ctx, kx, ry, key, pal.rgb, kw);
      kx += kw + 4;
    }
    spacedText(ctx, row.label, x + 88, ry - 1, {
      size: 11, weight: 700, tracking: 1.1, color: 'rgba(220,242,252,0.92)',
    });
  });
}

function drawTitle(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,6,12,0.42)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.85;
  const ring = ctx.createRadialGradient(480, 300, 4, 480, 300, 74);
  ring.addColorStop(0, 'rgba(180,240,255,0.22)');
  ring.addColorStop(1, 'rgba(180,240,255,0)');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(480, 300, 74, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,250,255,0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(480, 300, 46, 0, TAU);
  ctx.stroke();
  ctx.restore();
  glowText(ctx, 'VS', 480, 314, {
    size: 34, weight: 800, tracking: 2, align: 'center', color: 'rgba(235,252,255,0.9)',
    glow: '#9fe8ff', blur: 18,
  });

  const grad = ctx.createLinearGradient(190, 0, 770, 0);
  grad.addColorStop(0, PALETTE.p1.core);
  grad.addColorStop(0.34, '#f2ffff');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(0.66, '#fff2fe');
  grad.addColorStop(1, PALETTE.p2.core);
  glowText(ctx, 'NEON CLASH', 480, 150, {
    size: 84, weight: 800, tracking: 5, align: 'center', gradient: grad,
    glow: '#9fe8ff', blur: 34, passes: 2,
  });

  spacedText(ctx, 'T W O - P L A Y E R   F I G H T I N G', 480, 180, {
    size: 12, weight: 700, tracking: 3.2, align: 'center', color: 'rgba(200,232,248,0.8)',
  });

  controlCard(ctx, 18, 208, 232, 200, PALETTE.p1, 'PLAYER 1', [
    { keys: ['A', 'D'], label: 'MOVE' },
    { keys: ['W'], label: 'JUMP' },
    { keys: ['S'], label: 'BLOCK' },
    { keys: ['F'], label: 'JAB  ·  FAST' },
    { keys: ['G'], label: 'HEAVY  ·  HARD' },
    { keys: ['H'], label: 'KICK  ·  LONG' },
    { keys: ['U'], label: 'OVERDRIVE' },
  ]);
  controlCard(ctx, 710, 208, 232, 200, PALETTE.p2, 'PLAYER 2', [
    { keys: ['←', '→'], label: 'MOVE' },
    { keys: ['↑'], label: 'JUMP' },
    { keys: ['↓'], label: 'BLOCK' },
    { keys: ['J'], label: 'JAB  ·  FAST' },
    { keys: ['K'], label: 'HEAVY  ·  HARD' },
    { keys: ['L'], label: 'KICK  ·  LONG' },
    { keys: ['I'], label: 'OVERDRIVE' },
  ]);

  spacedText(ctx, '↓ + HEAVY THROWS  ·  DOUBLE-TAP DASHES  ·  WALLS BOUNCE', 480, 434, {
    size: 10, weight: 700, tracking: 2.2, align: 'center', color: 'rgba(185,220,240,0.8)',
  });
  spacedText(ctx, 'ARENAS: NEON DOCKS  ·  SKYLINE ROOF  ·  M SOUND', 480, 454, {
    size: 9, weight: 700, tracking: 2, align: 'center', color: 'rgba(160,196,216,0.6)',
  });

  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 330);
  glowText(ctx, 'PRESS ENTER TO FIGHT', 480, 496, {
    size: 25, weight: 800, tracking: 4, align: 'center', color: '#ffffff',
    glow: '#ffd166', blur: 26, alpha: 0.55 + pulse * 0.45,
  });
  spacedText(ctx, 'ESC PAUSE   ·   R RESTART   ·   M SOUND', 480, 520, {
    size: 9, weight: 600, tracking: 2, align: 'center', color: 'rgba(160,195,215,0.55)',
  });
}

// ---- frame -----------------------------------------------------------------

let vignetteCache = null;
let scanPattern = null;

export function render(ctx, world, ui = {}) {
  drawStage(ctx, world.stage, world.time);

  if (world.stageFlash > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(220,245,255,' + (0.1 * world.stageFlash).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  const shake = world.fx.shakeAmount;
  ctx.save();
  if (shake > 0.2) {
    const a = Math.random() * TAU;
    ctx.translate(Math.cos(a) * shake, Math.sin(a) * shake * 0.8);
  }
  // overdrive push-in
  const cam = world.camera;
  if (cam.zoom !== 1) {
    ctx.translate(480, 270);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -270);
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
    ctx.fillStyle = 'rgba(' + world.fx.flashColor + ',' + world.fx.flash.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (world.mode !== 'super') drawHUD(ctx, world);
  drawSuperCinematic(ctx, world);

  if (world.mode === 'title') drawTitle(ctx, world);
  drawIntro(ctx, world);
  drawKO(ctx, world);
  drawWin(ctx, world);
  if (ui.paused) drawPause(ctx, world);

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

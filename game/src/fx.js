// fx.js - impact sparks, embers, expanding rings, floating damage numbers,
// afterimages, blade slashes, barrier flashes, screen shake and win confetti.
// Pure data plus one draw pass.

import { random, range } from './random.js';

const TAU = Math.PI * 2;

export class FX {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.impacts = [];
    this.texts = [];
    this.ghosts = [];
    this.confetti = [];
    this.slashes = [];
    this.walls = [];
    this.shakeAmount = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
    this.time = 0;
  }

  reset() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.impacts.length = 0;
    this.texts.length = 0;
    this.ghosts.length = 0;
    this.confetti.length = 0;
    this.slashes.length = 0;
    this.walls.length = 0;
    this.shakeAmount = 0;
    this.flash = 0;
  }

  addParticle(p) {
    if (this.particles.length > 620) this.particles.shift();
    this.particles.push(p);
  }

  spark(x, y, dir, scale = 1, palette = null, power = 1) {
    const core = palette ? palette.core : '#ffffff';
    const rgb = palette ? palette.rgb : '255,255,255';
    this.impacts.push({ x, y, dir, scale, color: core, life: 0.18, max: 0.18 });
    const count = Math.round(18 + 12 * scale);
    for (let i = 0; i < count; i += 1) {
      const spread = range(random, -0.95, 0.95);
      const angle = dir + spread;
      const speed = range(random, 110, 520) * (0.6 + scale * 0.4);
      const life = range(random, 0.2, 0.5);
      this.addParticle({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + range(random, -90, 60),
        life, max: life, size: range(random, 1.2, 3.4) * scale,
        color: i % 3 === 0 ? '#fff7c2' : core, rgb,
        drag: 0.9, gravity: 260,
      });
    }
    for (let i = 0; i < Math.round(7 * scale); i += 1) {
      const angle = range(random, 0, TAU);
      const speed = range(random, 40, 170);
      const life = range(random, 0.26, 0.7);
      this.addParticle({
        kind: 'ember', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40,
        life, max: life, size: range(random, 1.5, 4) * scale,
        color: core, rgb, drag: 0.94, gravity: -30,
      });
    }
    this.rings.push({ x, y, r: 6 * scale, rTo: 44 * scale * (1 + power * 0.4), life: 0.28, max: 0.28, color: core, width: 3.4 * scale });
    this.rings.push({ x, y, r: 2, rTo: 22 * scale, life: 0.16, max: 0.16, color: '#ffffff', width: 2.2 });
    this.shake(2.2 * scale * power);
  }

  blockSpark(x, y, dir, scale = 1) {
    for (let i = 0; i < 12; i += 1) {
      const angle = dir + range(random, -1.3, 1.3);
      const speed = range(random, 120, 420);
      const life = range(random, 0.12, 0.3);
      this.addParticle({
        kind: 'shard', x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life, max: life, size: range(random, 1.4, 3.4), color: '#9fe8ff', rgb: '159,232,255',
        drag: 0.88, gravity: 120, spin: range(random, -8, 8),
      });
    }
    this.rings.push({ x, y, r: 4, rTo: 30 * scale, life: 0.2, max: 0.2, color: '#bfefff', width: 2 });
    this.shake(1.2 * scale);
  }

  hitText(x, y, text, color) {
    this.texts.push({ x, y, text, color, life: 0.8, max: 0.8, vy: -58, size: 32 });
  }

  callout(x, y, text, color, size = 18) {
    this.texts.push({ x, y, text, color, life: 1.1, max: 1.1, vy: -34, size });
  }

  pushGhost(skeleton, color, rgb) {
    this.ghosts.push({ skeleton, color, rgb, life: 0.26, max: 0.26 });
    if (this.ghosts.length > 40) this.ghosts.shift();
  }

  // A wide blade arc: three tapered strokes fanned around dir.
  slash(x, y, dir, color, scale = 1) {
    this.slashes.push({
      x, y, dir, color, scale,
      tilt: range(random, -0.22, 0.22),
      life: 0.24, max: 0.24,
    });
    for (let i = 0; i < 10; i += 1) {
      const a = dir + range(random, -0.7, 0.7);
      const speed = range(random, 260, 760) * scale;
      const life = range(random, 0.1, 0.26);
      this.addParticle({
        kind: 'spark', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life, max: life, size: range(random, 1, 2.4), color, rgb: '255,255,255',
        drag: 0.9, gravity: 0,
      });
    }
  }

  // Barrier hit: a tall flash hugging the stage edge.
  wallHit(side, color) {
    this.walls.push({ side, color, life: 0.5, max: 0.5 });
    const x = side === 'left' ? 62 : 898;
    for (let i = 0; i < 16; i += 1) {
      const life = range(random, 0.2, 0.5);
      this.addParticle({
        kind: 'spark', x, y: range(random, 250, 440),
        vx: (side === 'left' ? 1 : -1) * range(random, 60, 340),
        vy: range(random, -170, 90), life, max: life,
        size: range(random, 1.2, 3), color, rgb: '255,255,255',
        drag: 0.92, gravity: 160,
      });
    }
    this.shake(8);
  }

  burst(x, y, colors, count = 40) {
    for (let i = 0; i < count; i += 1) {
      const angle = range(random, -Math.PI, 0);
      const speed = range(random, 90, 520);
      const life = range(random, 0.4, 1.0);
      this.addParticle({
        kind: 'spark', x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life, max: life, size: range(random, 1.5, 4), color: colors[i % colors.length],
        rgb: '255,255,255', drag: 0.92, gravity: 520,
      });
    }
  }

  // The overdrive charge: a column of light plus orbiting embers.
  superBurst(x, y, palette) {
    this.rings.push({ x, y, r: 10, rTo: 190, life: 0.55, max: 0.55, color: palette.core, width: 6 });
    this.rings.push({ x, y, r: 4, rTo: 120, life: 0.4, max: 0.4, color: '#ffffff', width: 3 });
    for (let i = 0; i < 46; i += 1) {
      const a = range(random, 0, TAU);
      const radius = range(random, 20, 96);
      const life = range(random, 0.4, 0.9);
      this.addParticle({
        kind: 'ember',
        x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius * 0.9,
        vx: Math.cos(a) * 30, vy: -range(random, 60, 260),
        life, max: life, size: range(random, 1.4, 3.6),
        color: i % 4 === 0 ? '#ffffff' : palette.core, rgb: palette.rgb,
        drag: 0.94, gravity: -60,
      });
    }
    this.flashScreen(0.34, palette.rgb);
    this.shake(6);
  }

  confettiBurst(width, height, colors, count = 90) {
    for (let i = 0; i < count; i += 1) {
      this.confetti.push({
        x: range(random, 0, width), y: range(random, -height * 0.5, 30),
        vx: range(random, -40, 40), vy: range(random, 60, 190),
        w: range(random, 6, 13), h: range(random, 3, 7),
        rot: range(random, 0, TAU), spin: range(random, -6, 6),
        color: colors[i % colors.length], life: range(random, 2.2, 4.2), max: 4.2,
      });
    }
    if (this.confetti.length > 180) this.confetti.splice(0, this.confetti.length - 180);
  }

  shake(amount) {
    this.shakeAmount = Math.min(22, this.shakeAmount + amount);
  }

  flashScreen(alpha, color = '255,255,255') {
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  step(dt) {
    this.time += dt;
    this.shakeAmount *= Math.pow(0.0015, dt);
    if (this.shakeAmount < 0.05) this.shakeAmount = 0;
    this.flash *= Math.pow(0.0008, dt);
    if (this.flash < 0.005) this.flash = 0;

    for (const p of this.particles) {
      p.life -= dt;
      p.vy += (p.gravity || 0) * dt;
      const drag = Math.pow(p.drag ?? 0.92, dt * 60);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.spin) p.rot = (p.rot || 0) + p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);

    for (const im of this.impacts) im.life -= dt;
    this.impacts = this.impacts.filter((im) => im.life > 0);

    for (const t of this.texts) {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.96;
    }
    this.texts = this.texts.filter((t) => t.life > 0);

    for (const g of this.ghosts) g.life -= dt;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);

    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);

    for (const w of this.walls) w.life -= dt;
    this.walls = this.walls.filter((w) => w.life > 0);

    for (const c of this.confetti) {
      c.life -= dt;
      c.vy += 26 * dt;
      c.x += c.vx * dt + Math.sin(c.life * 4 + c.rot) * 12 * dt;
      c.y += c.vy * dt;
      c.rot += c.spin * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < 620);
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // barrier flashes first: they sit behind everything else
    for (const w of this.walls) {
      const k = w.life / w.max;
      const x = w.side === 'left' ? 24 : 906;
      const grad = ctx.createLinearGradient(x, 0, x + (w.side === 'left' ? 1 : -1) * 74, 0);
      grad.addColorStop(0, 'rgba(' + w.color + ',' + (0.55 * k).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + w.color + ',0)');
      ctx.fillStyle = grad;
      ctx.fillRect(w.side === 'left' ? x : x - 74, 120, 74, 360);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * k).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, 130);
      ctx.lineTo(x, 450);
      ctx.stroke();
    }

    for (const im of this.impacts) {
      const k = im.life / im.max;
      const radius = im.scale * (48 + (1 - k) * 34);
      const glow = ctx.createRadialGradient(im.x, im.y, 0, im.x, im.y, radius);
      glow.addColorStop(0, 'rgba(255,255,255,' + (0.95 * k).toFixed(3) + ')');
      glow.addColorStop(0.3, 'rgba(255,244,200,' + (0.75 * k).toFixed(3) + ')');
      glow.addColorStop(0.65, 'rgba(255,255,255,' + (0.18 * k).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(im.x, im.y, radius, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * k).toFixed(3) + ')';
      ctx.lineWidth = 2.4 * k + 0.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 10; i += 1) {
        const a = im.dir + (i / 10) * TAU + 0.2;
        const inner = radius * 0.16;
        const outer = radius * (0.55 + (0.45 * ((i * 37) % 10)) / 10);
        ctx.beginPath();
        ctx.moveTo(im.x + Math.cos(a) * inner, im.y + Math.sin(a) * inner);
        ctx.lineTo(im.x + Math.cos(a) * outer, im.y + Math.sin(a) * outer);
        ctx.stroke();
      }
    }

    // blade arcs
    for (const s of this.slashes) {
      const k = s.life / s.max;
      const grow = 1 - Math.pow(k, 2);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.dir + s.tilt);
      ctx.scale(s.scale, s.scale);
      ctx.globalAlpha = k;
      ctx.strokeStyle = s.color;
      for (let i = 0; i < 3; i += 1) {
        ctx.lineWidth = (7 - i * 2) * (0.5 + k * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, 34 + grow * 52 + i * 9, -0.85 + i * 0.1, 0.85 - i * 0.1);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 40 + grow * 56, -0.7, 0.7);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.particles) {
      const a = Math.min(1, p.life / p.max);
      if (p.kind === 'spark') {
        const speed = Math.hypot(p.vx, p.vy);
        const len = Math.min(26, speed * 0.024);
        const nx = speed > 1 ? p.vx / speed : 1;
        const ny = speed > 1 ? p.vy / speed : 0;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = a * 0.95;
        ctx.lineWidth = p.size * (0.5 + a * 0.7);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - nx * len, p.y - ny * len);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else if (p.kind === 'ember') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.7;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.9;
        ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
        ctx.restore();
      }
    }

    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const radius = r.r + (r.rTo - r.r) * (1 - Math.pow(1 - k, 3));
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    for (const t of this.texts) {
      const k = t.life / t.max;
      const pop = t.life > t.max - 0.06 ? 1.35 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2.4);
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = "800 " + t.size + "px 'DejaVu Sans', Arial, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(4,6,12,0.9)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }

    for (const c of this.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, c.life / 0.6);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }
}

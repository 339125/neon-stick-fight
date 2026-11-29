// fighter.js - one neon stick-fighter: input, physics, attack frames, blocking,
// hitstun, throws, the super meter and the overdrive, plus the procedural
// pose/skeleton the renderer draws. No images.

import { PHYSICS, RULES, MOVES, GROUND_Y, ARENA } from './config.js';

export const BASE_POSE = {
  torso: -1.46, head: 0.04,
  armFU: 0.72, armFL: -0.4, armBU: 1.05, armBL: 0.3,
  legFU: 1.3, legFL: 1.52, legBU: 1.86, legBL: 1.98,
  lift: 0, lean: 0,
};

export const POSE_KEYS = Object.keys(BASE_POSE);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;

function pose(overrides) {
  return { ...BASE_POSE, ...overrides };
}

export class Fighter {
  constructor({ player, x, facing, palette, input }) {
    this.player = player;              // 'p1' | 'p2'
    this.index = player === 'p1' ? 0 : 1;
    this.palette = palette;
    this.input = input;
    this.spawnX = x;
    this.spawnFacing = facing;
    this.pose = { ...BASE_POSE };
    this.reset(x, facing);
  }

  reset(x = this.spawnX, facing = this.spawnFacing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.onGround = true;
    this.airborne = false;
    this.health = RULES.maxHealth;
    this.ghostHealth = RULES.maxHealth;
    this.state = 'idle';
    this.stateTime = 0;
    this.attack = null;
    this.hitstun = 0;
    this.blockstun = 0;
    this.dashTime = 0;
    this.dashCooldown = 0;
    this.flash = 0;
    this.guardFlash = 0;
    this.airAttackUsed = false;
    this.tilt = 0;
    this.time = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.damageDealt = 0;
    this.maxCombo = 0;
    this.ghostDelay = 0;
    this.afterimageClock = 0;
    this.whooshed = false;
    this.koSpin = 0;
    // v2: meter, overdrive, throws, juggles and wall bounces
    this.meter = 0;
    this.meterPulse = 0;
    this.meterReady = false;
    this.superTime = 0;
    this.superHits = 0;
    this.throwTime = 0;
    this.throwPhase = 'none';
    this.throwVictim = null;
    this.grabbedBy = null;
    this.juggle = 0;
    this.juggleTimer = 0;
    this.wallEvent = null;
    this.wallBounceReady = true;
    this.wallBounceHold = 0;
    this.supersUsed = 0;
    this.throwsUsed = 0;
    this.jugglesDealt = 0;
    this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, false);
  }

  get isOut() {
    return this.state === 'ko';
  }

  canAct() {
    return this.state !== 'attack' && this.state !== 'hitstun' && this.state !== 'ko'
      && this.state !== 'win' && this.state !== 'dash' && this.state !== 'super'
      && this.state !== 'throw' && this.state !== 'grabbed' && this.blockstun <= 0;
  }

  get superReady() {
    return this.meter >= RULES.superCost;
  }

  addMeter(amount) {
    const wasReady = this.meterReady;
    this.meter = clamp(this.meter + amount, 0, RULES.meterMax);
    this.meterReady = this.meter >= RULES.superCost;
    if (this.meterReady && !wasReady) {
      this.meterPulse = 1;
      return true;
    }
    return false;
  }

  startAttack(key) {
    const move = MOVES[key];
    if (!move || key === 'super' || key === 'throw') return false;
    this.attack = { key, time: 0, phase: 'startup', hit: false, hits: 0, lastHitAt: -1 };
    this.state = 'attack';
    this.stateTime = 0;
    this.whooshed = false;
    this.tilt = 0;
    if (key === 'heavy') this.vx += this.facing * 55;
    if (key === 'kick') this.vx += this.facing * 90;
    return true;
  }

  startSuper(world) {
    if (!this.superReady || !this.onGround) return false;
    this.meter = 0;
    this.meterReady = false;
    this.meterPulse = 0;
    this.supersUsed += 1;
    this.state = 'super';
    this.stateTime = 0;
    this.superTime = 0;
    this.superHits = 0;
    this.vx = 0;
    this.attack = { key: 'super', time: 0, phase: 'startup', hit: false, hits: 0, lastHitAt: -1 };
    this.whooshed = false;
    world.onSuperStart(this);
    return true;
  }

  startThrow(victim, world) {
    this.state = 'throw';
    this.stateTime = 0;
    this.throwTime = 0;
    this.throwPhase = 'hold';
    this.throwVictim = victim;
    this.throwsUsed += 1;
    this.vx = 0;
    if (victim) {
      victim.state = 'grabbed';
      victim.grabbedBy = this;
      victim.attack = null;
      victim.hitstun = 0;
      victim.blockstun = 0;
      victim.combo = 0;
      victim.comboTimer = 0;
      victim.vx = 0;
      victim.vy = 0;
      victim.y = GROUND_Y;
      victim.onGround = true;
      victim.x = clamp(this.x + this.facing * 34, ARENA.left, ARENA.right);
      victim.snapPose(victim.grabbedPose());
      world.onGrab(this, victim);
    } else {
      this.throwPhase = 'whiff';
      world.onThrowWhiff(this);
    }
  }

  attackPhase() {
    if (!this.attack) return 'none';
    const move = MOVES[this.attack.key];
    const time = this.attack.time;
    if (time < move.startup) return 'startup';
    if (time < move.startup + move.active) return 'active';
    if (time < move.startup + move.active + move.recovery) return 'recovery';
    return 'done';
  }

  update(dt, world) {
    this.time += dt;
    this.stateTime += dt;
    this.flash = Math.max(0, this.flash - dt * 6.5);
    this.guardFlash = Math.max(0, this.guardFlash - dt * 5);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.ghostHealth += (this.health - this.ghostHealth) * Math.min(1, dt * 3.2);
    this.meterPulse = Math.max(0, this.meterPulse - dt * 1.6);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.juggleTimer > 0) {
      this.juggleTimer -= dt;
      if (this.juggleTimer <= 0) this.juggle = 0;
    }
    this.wallBounceHold = Math.max(0, this.wallBounceHold - dt);

    if (this.state === 'ko') {
      this.vx *= Math.pow(0.02, dt);
      this.vy += PHYSICS.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.y > GROUND_Y) { this.y = GROUND_Y; this.vy = 0; }
      this.x = clamp(this.x, ARENA.left, ARENA.right);
      this.koSpin += dt * (this.vx > 5 ? 2 : 0);
      this.blendPose(this.koPose(), dt, 12);
      this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, false, true);
      return;
    }

    if (this.state === 'grabbed') {
      // held in the opponent's grip: the attacker places us, we only pose.
      const holder = this.grabbedBy;
      if (!holder || holder.state !== 'throw') {
        this.state = 'idle';
        this.grabbedBy = null;
      } else {
        this.facing = -holder.facing;
        this.x = clamp(holder.x + holder.facing * 34, ARENA.left, ARENA.right);
        this.y = GROUND_Y;
        this.vx = 0;
        this.vy = 0;
        this.blendPose(this.grabbedPose(), dt, 24);
        this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, false);
        return;
      }
    }

    if (this.state === 'win') {
      this.vx *= Math.pow(0.02, dt);
      this.x = clamp(this.x + this.vx * dt, ARENA.left, ARENA.right);
      this.blendPose(this.winPose(), dt, 8);
      this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, false);
      return;
    }

    if (this.state === 'throw') {
      this.throwTime += dt;
      const hold = RULES.throwHold;
      const toss = hold + RULES.throwToss;
      if (this.throwPhase === 'whiff') {
        this.vx *= Math.pow(0.05, dt);
        this.blendPose(this.throwWhiffPose(), dt, 20);
        if (this.throwTime >= RULES.throwWhiff) {
          this.state = 'idle';
          this.throwPhase = 'none';
          this.stateTime = 0;
        }
      } else if (this.throwPhase === 'hold') {
        this.vx = 0;
        this.blendPose(this.throwHoldPose(), dt, 26);
        if (this.throwTime >= hold) {
          this.throwPhase = 'toss';
          world.finishThrow(this, this.throwVictim);
          this.throwVictim = null;
        }
      } else {
        this.blendPose(this.throwTossPose(), dt, 24);
        this.vx *= Math.pow(0.05, dt);
        if (this.throwTime >= toss + 0.14) {
          this.state = 'idle';
          this.throwPhase = 'none';
          this.stateTime = 0;
        }
      }
      this.integrate(dt);
      this.finishFrame(world);
      return;
    }

    if (this.state === 'super') {
      this.superTime += dt;
      this.attack.time += dt;
      const phase = this.attackPhase();
      this.attack.phase = phase;
      if (phase === 'startup') {
        this.vx *= Math.pow(0.02, dt);
        this.blendPose(this.superChargePose(), dt, 24);
      } else if (phase === 'active') {
        this.vx = this.facing * PHYSICS.superDash;
        this.blendPose(this.superStrikePose(), dt, 34);
      } else {
        this.vx *= Math.pow(0.02, dt);
        this.blendPose(this.superRecoverPose(), dt, 20);
      }
      if (phase === 'done') {
        this.attack = null;
        this.state = 'idle';
        this.stateTime = 0;
        world.onSuperEnd(this);
      }
      this.integrate(dt);
      this.finishFrame(world);
      return;
    }

    const opponent = world.other(this);
    const active = world.mode === 'fight';

    if (this.hitstun > 0) {
      this.hitstun -= dt;
      this.state = 'hitstun';
      this.integrate(dt);
      if (this.hitstun <= 0 && this.onGround) {
        this.state = 'idle';
        this.stateTime = 0;
        this.wallBounceReady = true;
      }
      this.blendPose(this.hitstunPose(), dt, 14);
      this.finishFrame(world);
      return;
    }

    if (this.blockstun > 0) {
      this.blockstun -= dt;
      this.state = 'block';
      this.integrate(dt);
      this.blendPose(this.blockPose(), dt, 20);
      this.finishFrame(world);
      return;
    }

    if (this.state === 'attack') {
      const move = MOVES[this.attack.key];
      this.attack.time += dt;
      const phase = this.attackPhase();
      this.attack.phase = phase;
      if (phase === 'active' && !this.whooshed) {
        this.whooshed = true;
        world.onWhiff(this, this.attack.key);
      }
      if (phase === 'done') {
        this.attack = null;
        this.state = 'idle';
        this.stateTime = 0;
      }
      this.vx *= Math.pow(0.0009, dt);
      this.integrate(dt);
      this.blendPose(this.attackPose(this.attack ? this.attack.key : 'jab', phase), dt, 30);
      this.finishFrame(world);
      return;
    }

    if (this.state === 'dash') {
      this.dashTime -= dt;
      this.integrate(dt);
      if (this.dashTime <= 0) {
        this.state = this.onGround ? 'idle' : 'jump';
        this.stateTime = 0;
      }
      this.blendPose(this.dashPose(), dt, 26);
      this.finishFrame(world);
      return;
    }

    // Free movement: face the opponent, then read this player's held keys.
    if (opponent && this.canAct() && active) {
      const want = opponent.x >= this.x ? 1 : -1;
      if (want !== this.facing && Math.abs(opponent.x - this.x) > 26) this.facing = want;
    }

    if (active && this.canAct()) {
      const pressed = (action) => this.input.pressed(this.player, action);
      const held = (action) => this.input.isDown(this.player, action);

      if (pressed('super') && this.onGround && this.superReady) {
        this.startSuper(world);
      } else if (this.onGround && held('down') && pressed('heavy')) {
        world.attemptThrow(this);
      } else if (this.onGround && this.input.takeDash(this.player) && this.dashCooldown <= 0) {
        this.state = 'dash';
        this.dashTime = PHYSICS.dashTime;
        this.dashCooldown = PHYSICS.dashCooldown;
        this.vx = this.facing * PHYSICS.dashSpeed;
        world.onDash(this);
      } else if (this.onGround && pressed('up')) {
        this.vy = PHYSICS.jumpVelocity;
        this.onGround = false;
        this.airborne = true;
        this.airAttackUsed = false;
        this.state = 'jump';
        world.onJump(this);
      } else if (this.onGround && held('down')) {
        this.state = 'block';
        this.vx *= Math.pow(0.02, dt);
      } else if (!this.onGround && (pressed('jab') || pressed('heavy') || pressed('kick')) && !this.airAttackUsed) {
        this.airAttackUsed = true;
        this.startAttack('air');
        world.onStartAttack(this, 'air');
      } else if (pressed('jab')) {
        this.startAttack('jab');
        world.onStartAttack(this, 'jab');
      } else if (pressed('heavy')) {
        this.startAttack('heavy');
        world.onStartAttack(this, 'heavy');
      } else if (pressed('kick')) {
        this.startAttack('kick');
        world.onStartAttack(this, 'kick');
      } else if (this.onGround) {
        let dir = 0;
        if (held('left')) dir -= 1;
        if (held('right')) dir += 1;
        if (dir !== 0) {
          this.state = 'walk';
          this.vx = dir * PHYSICS.walkSpeed;
          this.facing = dir;
        } else {
          this.state = 'idle';
          this.vx *= Math.pow(0.0001, dt);
        }
      } else {
        this.state = 'jump';
        let dir = 0;
        if (held('left')) dir -= 1;
        if (held('right')) dir += 1;
        if (dir !== 0) this.vx += dir * PHYSICS.walkSpeed * PHYSICS.airControl * dt * 6;
      }
    } else if (this.state !== 'jump' && this.state !== 'walk' && this.state !== 'block') {
      this.state = this.onGround ? 'idle' : 'jump';
    }

    this.integrate(dt);

    let target;
    if (!this.onGround) target = this.jumpPose();
    else if (this.state === 'block') target = this.blockPose();
    else if (this.state === 'walk') target = this.walkPose();
    else target = this.idlePose();
    this.blendPose(target, dt, 16);
    this.finishFrame(world);
  }

  integrate(dt) {
    // a juggled body hangs a little longer, so combos can be extended
    const floated = !this.onGround && this.hitstun > 0;
    const g = floated ? PHYSICS.gravity * RULES.juggleGravity : PHYSICS.gravity;
    this.vy += g * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y >= GROUND_Y) {
      if (!this.onGround && this.vy > 400) this.tilt = 4;
      this.y = GROUND_Y;
      this.vy = 0;
      this.onGround = true;
      this.airborne = false;
      this.airAttackUsed = false;
      this.wallBounceReady = true;
      if (this.hitstun > 0 && this.hitstun < 0.08) {
        this.state = 'idle';
      }
    } else {
      this.onGround = false;
      this.airborne = true;
    }
    if (this.onGround) this.vx *= Math.pow(0.02, dt);
    else this.vx *= Math.pow(PHYSICS.airFriction, dt * 60);

    // energy barrier: a fast body slams the wall and rebounds
    const hitLeft = this.x <= ARENA.left;
    const hitRight = this.x >= ARENA.right;
    if ((hitLeft || hitRight) && this.wallBounceReady && this.wallBounceHold <= 0
      && Math.abs(this.vx) >= PHYSICS.wallBounceMin && (this.hitstun > 0 || this.state === 'hitstun')) {
      this.x = hitLeft ? ARENA.left + 2 : ARENA.right - 2;
      this.wallEvent = hitLeft ? 'left' : 'right';
      this.vx = -this.vx * PHYSICS.wallBounce;
      this.vy = Math.min(this.vy, -180);
      this.onGround = false;
      this.wallBounceReady = false;
      this.wallBounceHold = 0.25;
    }

    this.x = clamp(this.x, ARENA.left, ARENA.right);
    this.vx = clamp(this.vx, -1000, 1000);
  }

  finishFrame(world) {
    this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, !this.onGround, this.state === 'ko');
    if (this.wallEvent) {
      world.onWallBounce(this, this.wallEvent);
      this.wallEvent = null;
    }
    if (this.state === 'dash' || this.state === 'super'
      || (this.state === 'attack' && this.attack && this.attack.phase === 'active')) {
      this.afterimageClock -= 1 / 60;
      if (this.afterimageClock <= 0) {
        this.afterimageClock = this.state === 'super' ? 0.028 : this.state === 'dash' ? 0.035 : 0.06;
        world.fx.pushGhost(this.skeleton, this.palette.core, this.palette.rgb);
      }
    }
  }

  blendPose(target, dt, rate) {
    const k = 1 - Math.exp(-rate * dt);
    for (const key of POSE_KEYS) {
      const to = target[key] ?? BASE_POSE[key];
      this.pose[key] += (to - this.pose[key]) * k;
    }
    this.tilt += (0 - this.tilt) * Math.min(1, dt * 10);
  }

  snapPose(target) {
    for (const key of POSE_KEYS) this.pose[key] = target[key] ?? BASE_POSE[key];
    this.skeleton = computeSkeleton(this.pose, this.facing, this.x, this.y, !this.onGround, this.state === 'ko');
  }

  idlePose() {
    const breathe = Math.sin(this.time * 2.6) * 0.02;
    return pose({
      torso: -1.44 + breathe,
      head: 0.03 + breathe * 0.5,
      armFU: 1.0 + breathe * 1.5,
      armFL: -1.3 - breathe,
      armBU: 1.45 - breathe,
      armBL: -0.95,
      legFU: 1.34 + breathe * 0.6,
      legFL: 1.64,
      legBU: 1.92 - breathe * 0.6,
      legBL: 2.08,
      lift: Math.sin(this.time * 2.6) * 1.2,
    });
  }

  walkPose() {
    const p = this.time * 10.5;
    const s = Math.sin(p);
    const bob = Math.abs(Math.cos(p)) * 2.2;
    return pose({
      torso: -1.44,
      armFU: 1.0 - s * 0.2,
      armFL: -1.3 + s * 0.12,
      armBU: 1.45 + s * 0.2,
      armBL: -0.95 + s * 0.1,
      legFU: 1.34 + s * 0.34,
      legFL: 1.64 + s * 0.3 + 0.28 * Math.max(0, -s),
      legBU: 1.92 - s * 0.34,
      legBL: 2.08 - s * 0.3 + 0.28 * Math.max(0, s),
      lift: -bob,
    });
  }

  jumpPose() {
    return pose({
      torso: -1.5,
      armFU: 0.25, armFL: 0.15, armBU: 1.35, armBL: 1.15,
      legFU: 0.9, legFL: 2.25, legBU: 1.15, legBL: 2.4,
    });
  }

  dashPose() {
    return pose({
      torso: -1.2,
      armFU: 1.9, armFL: 2.15, armBU: 2.05, armBL: 2.3,
      legFU: 1.05, legFL: 1.35, legBU: 1.75, legBL: 1.95,
      lean: 8,
    });
  }

  blockPose() {
    return pose({
      torso: -1.5,
      armFU: 0.3, armFL: -1.3, armBU: 0.46, armBL: -1.08,
      legFU: 1.36, legFL: 1.88, legBU: 1.94, legBL: 2.12,
      lift: 7,
    });
  }

  hitstunPose() {
    return pose({
      torso: -2.04,
      head: 0.55,
      armFU: 2.35, armFL: 2.6, armBU: 2.62, armBL: 2.82,
      legFU: 1.52, legFL: 2.15, legBU: 1.38, legBL: 1.58,
      lean: -12,
      lift: -3,
    });
  }

  winPose() {
    const bounce = Math.sin(this.time * 4.2);
    return pose({
      torso: -1.5,
      armFU: -1.3, armFL: -1.1, armBU: -1.5, armBL: -1.25,
      legFU: 1.34, legFL: 1.56, legBU: 1.9, legBL: 2.02,
      lift: -4 + bounce * 4,
    });
  }

  koPose() {
    return pose({
      torso: -3.0,
      head: 0.15,
      armFU: 2.75, armFL: 2.95, armBU: 2.3, armBL: 2.5,
      legFU: 0.32, legFL: 0.5, legBU: 0.65, legBL: 0.85,
    });
  }

  // The overdrive: crouched charge, a low lunging strike, then a wide settle.
  superChargePose() {
    const shake = Math.sin(this.time * 46) * 0.05;
    return pose({
      torso: -1.28 + shake,
      head: 0.16,
      armFU: 2.5, armFL: 2.86, armBU: 2.72, armBL: 3.0,
      legFU: 1.62, legFL: 2.3, legBU: 1.12, legBL: 1.42,
      lift: 9 + Math.sin(this.time * 30) * 1.4,
      lean: -9,
    });
  }

  superStrikePose() {
    return pose({
      torso: -1.24,
      head: 0.1,
      armFU: -0.12, armFL: 0.02, armBU: 2.6, armBL: 2.9,
      legFU: 0.86, legFL: 1.12, legBU: 1.9, legBL: 2.24,
      lean: 16,
      lift: 2,
    });
  }

  superRecoverPose() {
    return pose({
      torso: -1.62,
      head: 0.2,
      armFU: 1.9, armFL: 2.3, armBU: 2.1, armBL: 2.4,
      legFU: 1.16, legFL: 1.62, legBU: 1.86, legBL: 2.1,
      lean: 5,
      lift: 3,
    });
  }

  throwHoldPose() {
    return pose({
      torso: -1.36,
      head: 0.18,
      armFU: -0.2, armFL: 0.06, armBU: -0.34, armBL: 0.0,
      legFU: 1.2, legFL: 1.62, legBU: 1.86, legBL: 2.22,
      lean: 6,
      lift: 2,
    });
  }

  throwTossPose() {
    return pose({
      torso: -1.72,
      head: 0.4,
      armFU: -1.05, armFL: -0.72, armBU: -1.2, armBL: -0.9,
      legFU: 1.34, legFL: 1.9, legBU: 1.7, legBL: 2.0,
      lean: -13,
      lift: 4,
    });
  }

  throwWhiffPose() {
    return pose({
      torso: -1.2,
      armFU: 0.0, armFL: 0.45, armBU: 0.2, armBL: 0.6,
      legFU: 1.5, legFL: 1.72, legBU: 1.9, legBL: 2.04,
      lean: 7,
    });
  }

  grabbedPose() {
    return pose({
      torso: -1.96,
      head: 0.5,
      armFU: 2.2, armFL: 2.5, armBU: 2.4, armBL: 2.7,
      legFU: 1.44, legFL: 1.86, legBU: 1.72, legBL: 2.0,
      lean: -8,
      lift: 3,
    });
  }

  attackPose(key, phase) {
    const windup = phase === 'startup';
    const strike = phase === 'active';
    if (key === 'jab') {
      if (windup) return pose({ armFU: 1.25, armFL: 0.62, torso: -1.5, lean: -2 });
      if (strike) return pose({ armFU: -0.06, armFL: 0.02, armBU: 1.0, armBL: 0.1, torso: -1.38, lean: 5, legFU: 1.2, legFL: 1.45 });
      return pose({ armFU: 0.35, armFL: -0.15, torso: -1.46, lean: 1 });
    }
    if (key === 'heavy') {
      if (windup) return pose({ armFU: 2.05, armFL: 2.25, armBU: 0.7, armBL: 0.2, torso: -1.6, lean: -5, legBU: 1.98 });
      if (strike) return pose({ armFU: -0.12, armFL: 0.0, armBU: 2.35, armBL: 2.55, torso: -1.3, lean: 10, legFU: 1.05, legFL: 1.3, legBU: 1.95 });
      return pose({ armFU: 0.4, armFL: 0.15, torso: -1.42, lean: 3 });
    }
    if (key === 'kick') {
      if (windup) return pose({ legFU: 1.86, legFL: 2.55, torso: -1.58, armFU: 1.8, armBU: 2.0, lift: 2 });
      if (strike) return pose({
        legFU: 0.16, legFL: 0.02, legBU: 1.56, legBL: 1.68,
        torso: -2.02, armFU: 2.15, armFL: 2.42, armBU: 2.55, armBL: 2.72, lean: 8,
      });
      return pose({ legFU: 1.05, legFL: 2.0, torso: -1.58, armFU: 1.2, armBU: 1.6 });
    }
    if (key === 'super') {
      return this.superStrikePose();
    }
    if (key === 'throw') {
      return this.throwHoldPose();
    }
    return pose({
      torso: -1.62,
      armFU: 0.75, armFL: 0.55, armBU: 1.45, armBL: 1.3,
      legFU: 1.0, legFL: 2.2, legBU: 1.2, legBL: 2.4,
    });
  }

  hurtbox() {
    return { x: this.x - 26, y: this.y - 192, w: 52, h: 188 };
  }
}

/**
 * Turns a pose into named joint positions in screen space. Angles are absolute,
 * measured with +x forward and +y down, then mirrored by facing. Grounded poses
 * settle so the lowest foot touches the floor; airborne and knocked-down poses
 * use a fixed pelvis height instead.
 */
export function computeSkeleton(p, facing, x, feetY, airborne = false, lying = false) {
  const at = (origin, angle, len) => ({ x: origin.x + Math.cos(angle) * len, y: origin.y + Math.sin(angle) * len });
  const pelvis = { x: p.lean || 0, y: 0 };
  const chest = at(pelvis, p.torso, 56);
  const neck = at(chest, p.torso, 12);
  const head = at(neck, p.torso + (p.head || 0), 12);
  const px = -Math.sin(p.torso);
  const py = Math.cos(p.torso);

  const shoulderF = { x: chest.x + px * 5, y: chest.y + py * 5 };
  const shoulderB = { x: chest.x - px * 6, y: chest.y - py * 6 };
  const elbowF = at(shoulderF, p.armFU, 30);
  const handF = at(elbowF, p.armFL, 29);
  const elbowB = at(shoulderB, p.armBU, 30);
  const handB = at(elbowB, p.armBL, 29);

  const hipF = { x: pelvis.x + px * 5, y: pelvis.y + py * 5 };
  const hipB = { x: pelvis.x - px * 5, y: pelvis.y - py * 5 };
  const kneeF = at(hipF, p.legFU, 41);
  const ankleF = at(kneeF, p.legFL, 43);
  const toeF = { x: ankleF.x + 16, y: ankleF.y + 3 };
  const kneeB = at(hipB, p.legBU, 41);
  const ankleB = at(kneeB, p.legBL, 43);
  const toeB = { x: ankleB.x + 16, y: ankleB.y + 3 };

  let shift;
  if (lying) shift = -37;
  else if (airborne) shift = -92;
  else shift = -(Math.max(ankleF.y, ankleB.y) + 7) + (p.lift || 0);

  const map = (pt) => ({ x: x + pt.x * facing, y: feetY + pt.y + shift });
  const points = {};
  for (const [name, pt] of Object.entries({ pelvis, chest, neck, head, shoulderF, shoulderB, elbowF, handF, elbowB, handB, hipF, hipB, kneeF, ankleF, toeF, kneeB, ankleB, toeB })) {
    points[name] = map(pt);
  }
  points.headR = 13;
  points.facing = facing;
  points.lying = lying;
  return points;
}

export { TAU, clamp };

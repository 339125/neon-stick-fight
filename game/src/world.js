// world.js - the match: rounds, the clock, best-of-three pips, hit resolution,
// block chip, combos, juggles, throws, wall bounces, the overdrive cinematic,
// stage selection, KO and the rematch flow. Owns both fighters and the FX.

import { MOVES, RULES, PALETTE, ARENA, GROUND_Y, STAGES } from './config.js';
import { Fighter } from './fighter.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';
import { Replay } from './replay.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function freshStats() {
  return {
    damage: [0, 0], hits: [0, 0], blocks: [0, 0],
    supers: [0, 0], throws: [0, 0], juggles: [0, 0],
    walls: [0, 0], maxCombo: [0, 0],
  };
}

export class Match {
  constructor(input) {
    this.input = input;
    this.sound = new Sound();
    this.fx = new FX();
    this.replay = new Replay();
    this.fighters = [
      new Fighter({ player: 'p1', x: 332, facing: 1, palette: PALETTE.p1, input }),
      new Fighter({ player: 'p2', x: 628, facing: -1, palette: PALETTE.p2, input }),
    ];
    this.mode = 'title';
    this.modeTime = 0;
    this.time = 0;
    this.round = 1;
    this.wins = [0, 0];
    this.timer = RULES.roundSeconds;
    this.hitstop = 0;
    this.fightFlash = 0;
    this.koTime = 0;
    this.koWinner = null;
    this.koLoser = null;
    this.koTitle = 'K.O.';
    this.koSub = '';
    this.matchWinner = null;
    this.drawRound = false;
    this.banner = '';
    this.freeze = false;
    this.stage = 0;
    this.stageFlash = 0;
    this.stats = freshStats();
    this.lastHit = null;
    this.superHero = null;
    this.superTime = 0;
    this.camera = { zoom: 1, x: 480, y: 270 };
    this.settings = { muted: false, showHints: true };
    this.seedTitle();
  }

  get stageInfo() {
    return STAGES[this.stage] || STAGES[0];
  }

  other(fighter) {
    return this.fighters[0] === fighter ? this.fighters[1] : this.fighters[0];
  }

  seedTitle() {
    this.mode = 'title';
    this.modeTime = 0;
    this.round = 1;
    this.wins = [0, 0];
    this.timer = RULES.roundSeconds;
    this.matchWinner = null;
    this.koWinner = null;
    this.koLoser = null;
    this.koTime = 0;
    this.stage = 0;
    this.superHero = null;
    this.superTime = 0;
    this.camera.zoom = 1;
    this.camera.x = 480;
    this.fx.reset();
    this.replay.reset();
    this.stats = freshStats();
    this.lastHit = null;
    this.fighters[0].reset(332, 1);
    this.fighters[1].reset(628, -1);
    for (const f of this.fighters) {
      f.snapPose(f.idlePose());
    }
  }

  startMatch() {
    this.wins = [0, 0];
    this.round = 1;
    this.matchWinner = null;
    this.stats = freshStats();
    this.lastHit = null;
    this.fx.reset();
    this.replay.reset();
    this.sound.play('select');
    this.startRound();
  }

  startRound() {
    this.mode = 'intro';
    this.modeTime = 0;
    this.timer = RULES.roundSeconds;
    this.hitstop = 0;
    this.koWinner = null;
    this.koLoser = null;
    this.superHero = null;
    this.superTime = 0;
    this.koTime = 0;
    this.fightFlash = 0;
    this.drawRound = false;
    this.stage = (this.round - 1) % STAGES.length;
    this.stageFlash = 1;
    this.camera.zoom = 1;
    this.camera.x = 480;
    const [a, b] = this.fighters;
    a.reset(332, 1);
    b.reset(628, -1);
    for (const f of this.fighters) {
      f.snapPose(f.idlePose());
    }
    this.sound.play('bell');
  }

  update(dt) {
    if (this.freeze) return;
    this.simulate(dt);
    this.record();
  }

  /** One tick of pose snapshots, so the win screen can replay the finish. */
  record() {
    if (this.mode === 'title') return;
    this.replay.push(this.time, this.fighters[0], this.fighters[1], this.hitstop > 0 ? 1 : 0);
  }

  simulate(dt) {
    this.time += dt;
    this.modeTime += dt;
    this.fightFlash = Math.max(0, this.fightFlash - dt);
    this.stageFlash = Math.max(0, this.stageFlash - dt * 0.8);
    this.fx.step(dt * (this.hitstop > 0 ? 0.08 : 1));

    // camera: a slow push-in while an overdrive is charging
    const zoomTarget = this.mode === 'super' ? 1.11 : 1;
    this.camera.zoom += (zoomTarget - this.camera.zoom) * Math.min(1, dt * 5.5);
    const focus = this.mode === 'super' && this.superHero ? this.superHero.x : 480;
    this.camera.x += (focus - this.camera.x) * Math.min(1, dt * 3.4);

    if (this.mode === 'title') {
      for (const f of this.fighters) f.update(dt, this);
      this.resolvePush();
      return;
    }

    if (this.mode === 'super') {
      // the world holds still for the charge; only the hero moves at full speed
      this.superTime += dt;
      for (const f of this.fighters) f.update(f === this.superHero ? dt : dt * 0.1, this);
      this.resolvePush();
      if (this.superTime >= RULES.superFreeze) {
        this.mode = 'fight';
        this.modeTime = 0;
        this.fightFlash = 0;
        this.fx.flashScreen(0.22, this.superHero ? this.superHero.palette.rgb : '255,255,255');
      }
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    if (this.mode === 'intro') {
      for (const f of this.fighters) f.update(dt, this);
      if (this.modeTime >= 1.0) {
        this.mode = 'fight';
        this.modeTime = 0;
        this.fightFlash = 0.55;
      }
      return;
    }

    if (this.mode === 'fight') {
      this.timer = Math.max(0, this.timer - dt);
      for (const f of this.fighters) f.update(dt, this);
      this.resolvePush();
      this.checkHits();
      if (this.mode === 'fight' && this.timer <= 0) this.timeUp();
      return;
    }

    if (this.mode === 'ko') {
      this.koTime += dt;
      const slow = this.koTime < 0.55;
      const sdt = dt * (slow ? 0.3 : 1);
      for (const f of this.fighters) f.update(sdt, this);
      this.resolvePush();
      if (this.koTime >= RULES.koHold) {
        if (this.matchWinner !== null) {
          this.mode = 'matchEnd';
          this.modeTime = 0;
          const winner = this.fighters[this.matchWinner];
          this.fx.confettiBurst(960, 540, [winner.palette.core, '#ffffff', PALETTE.gold, winner.palette.mid], 110);
          this.sound.play('win');
        } else if (this.drawRound) {
          this.startRound();
        } else {
          this.round += 1;
          this.startRound();
        }
      }
      return;
    }

    if (this.mode === 'matchEnd') {
      const winner = this.fighters[this.matchWinner];
      winner.state = 'win';
      winner.update(dt, this);
      const loser = this.other(winner);
      if (loser.state !== 'ko') loser.state = 'idle';
      loser.update(dt, this);
      return;
    }
  }

  resolvePush() {
    const [a, b] = this.fighters;
    if (a.state === 'grabbed' || b.state === 'grabbed') return;
    const dx = b.x - a.x;
    const dist = Math.abs(dx);
    if (dist < 56 && a.y === b.y) {
      const push = (56 - dist) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
      a.x = clamp(a.x, ARENA.left, ARENA.right);
      b.x = clamp(b.x, ARENA.left, ARENA.right);
    }
  }

  checkHits() {
    for (const attacker of this.fighters) {
      const inAttack = attacker.state === 'attack' || attacker.state === 'super';
      if (!inAttack || !attacker.attack || attacker.attack.hit) continue;
      if (attacker.attackPhase() !== 'active') continue;
      const key = attacker.attack.key;
      const move = MOVES[key];
      if (move.multi) {
        if (attacker.attack.hits >= move.hits) continue;
        if (attacker.attack.time - attacker.attack.lastHitAt < move.multi) continue;
      }
      const defender = this.other(attacker);
      if (defender.state === 'ko' || defender.state === 'grabbed') continue;
      const forward = (defender.x - attacker.x) * attacker.facing;
      const hitTop = attacker.y + move.hitY - move.hitH / 2;
      const hitBottom = attacker.y + move.hitY + move.hitH / 2;
      const hurt = defender.hurtbox();
      const vertical = hitTop < hurt.y + hurt.h && hitBottom > hurt.y;
      if (forward > -14 && forward < move.reach + 26 && vertical) {
        if (move.multi) {
          attacker.attack.hits += 1;
          attacker.attack.lastHitAt = attacker.attack.time;
          if (attacker.attack.hits >= move.hits) attacker.attack.hit = true;
        } else {
          attacker.attack.hit = true;
        }
        this.applyHit(attacker, defender, move, key);
        if (this.mode !== 'fight') break;
      }
    }
  }

  applyHit(attacker, defender, move, key) {
    const dir = Math.sign(defender.x - attacker.x) || attacker.facing;
    const contactX = defender.x - dir * 30;
    const contactY = defender.y + move.hitY * 0.9;
    const isSuper = key === 'super';
    const blocked = defender.state === 'block' && defender.onGround && !isSuper;

    if (blocked) {
      const chip = Math.max(RULES.minChip, Math.round(move.damage * RULES.blockChip));
      defender.health = Math.max(0, defender.health - chip);
      defender.blockstun = 0.16;
      defender.guardFlash = 1;
      defender.vx = dir * move.knockback * 0.3;
      defender.addMeter(RULES.meterBlocked);
      attacker.addMeter(RULES.meterDealt * 0.35);
      this.fx.blockSpark(contactX, contactY, dir > 0 ? 0 : Math.PI, move.spark);
      this.fx.hitText(contactX, contactY - 26, 'BLOCK', '#9fe8ff');
      this.sound.play('block');
      this.stats.blocks[defender.index] += 1;
      this.hitstop = Math.max(this.hitstop, move.hitstop * 0.55);
      if (defender.health <= 0) this.knockOut(defender, attacker, true);
      return;
    }

    const wasAirborne = !defender.onGround;
    const scale = Math.max(0.55, move.comboScale ** attacker.combo);
    const damage = Math.max(1, Math.round(move.damage * scale));
    defender.health = Math.max(0, defender.health - damage);
    defender.hitstun = move.hitstun + (isSuper ? 0.06 : 0);
    defender.state = 'hitstun';
    defender.stateTime = 0;
    defender.attack = null;
    defender.blockstun = 0;
    defender.flash = 1;
    defender.vx = dir * move.knockback;
    if (move.lift) {
      defender.vy = move.lift;
      defender.onGround = false;
    }

    if (wasAirborne) {
      attacker.juggle += 1;
      attacker.juggleTimer = RULES.juggleWindow;
      attacker.jugglesDealt += 1;
      this.stats.juggles[attacker.index] += 1;
      defender.vy = Math.min(defender.vy, -RULES.juggleLift);
      defender.onGround = false;
    }

    defender.combo = 0;
    defender.comboTimer = 0;

    attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
    attacker.comboTimer = RULES.comboWindow;
    attacker.maxCombo = Math.max(attacker.maxCombo, attacker.combo);
    this.stats.maxCombo[attacker.index] = Math.max(this.stats.maxCombo[attacker.index], attacker.combo);
    attacker.damageDealt += damage;
    this.stats.damage[attacker.index] += damage;
    this.stats.hits[attacker.index] += 1;
    attacker.addMeter(RULES.meterDealt * (move.meter || 1));
    defender.addMeter(RULES.meterTaken * (isSuper ? 0.5 : 1));

    this.fx.spark(contactX, contactY, dir > 0 ? 0 : Math.PI, move.spark, attacker.palette, isSuper ? 1.5 : 1);
    if (isSuper) {
      this.fx.slash(defender.x, defender.y - 108, dir > 0 ? 0 : Math.PI, attacker.palette.core, 1.5);
      this.fx.flashScreen(0.26, attacker.palette.rgb);
      this.fx.shake(9);
    }
    this.fx.hitText(defender.x, defender.y - 158, String(damage), attacker.combo >= 3 ? PALETTE.gold : '#ffffff');
    this.fx.shake(3.4 * move.spark);
    this.fx.flashScreen(0.07 + move.spark * 0.035, attacker.palette.rgb);
    this.sound.play(move.sound, move.spark);
    this.hitstop = Math.max(this.hitstop, move.hitstop);

    this.lastHit = {
      key,
      label: move.label,
      damage,
      combo: attacker.combo,
      juggle: attacker.juggle,
      wall: false,
      attacker: attacker.index,
      attackerSkeleton: attacker.skeleton,
      defenderSkeleton: defender.skeleton,
      x: contactX,
      y: contactY,
      time: this.time,
    };

    if (defender.health <= 0) this.knockOut(defender, attacker, false);
  }

  attemptThrow(attacker) {
    const defender = this.other(attacker);
    const dx = Math.abs(defender.x - attacker.x);
    const canGrab = defender.state !== 'ko' && defender.state !== 'hitstun'
      && defender.state !== 'grabbed' && defender.onGround;
    if (canGrab && dx <= RULES.throwRange && Math.abs(defender.y - attacker.y) < 24) {
      attacker.facing = defender.x >= attacker.x ? 1 : -1;
      attacker.startThrow(defender, this);
    } else {
      attacker.startThrow(null, this);
    }
    return true;
  }

  onGrab(attacker, victim) {
    this.fx.callout(victim.x, victim.y - 196, 'GRAB', PALETTE.gold, 18);
    this.fx.blockSpark(victim.x, victim.y - 110, attacker.facing > 0 ? 0 : Math.PI, 0.8);
    this.sound.play('block');
    this.hitstop = Math.max(this.hitstop, 0.05);
  }

  finishThrow(attacker, victim) {
    if (!victim) return;
    victim.grabbedBy = null;
    const dir = Math.sign(victim.x - attacker.x) || attacker.facing;
    const damage = Math.max(1, Math.round(MOVES.throw.damage + 9));
    victim.health = Math.max(0, victim.health - damage);
    victim.state = 'hitstun';
    victim.stateTime = 0;
    victim.hitstun = 0.62;
    victim.flash = 1;
    victim.vx = dir * 430;
    victim.vy = -560;
    victim.onGround = false;
    victim.airborne = true;
    victim.combo = 0;
    victim.comboTimer = 0;

    attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
    attacker.comboTimer = RULES.comboWindow;
    attacker.maxCombo = Math.max(attacker.maxCombo, attacker.combo);
    this.stats.maxCombo[attacker.index] = Math.max(this.stats.maxCombo[attacker.index], attacker.combo);
    attacker.damageDealt += damage;
    this.stats.damage[attacker.index] += damage;
    this.stats.hits[attacker.index] += 1;
    this.stats.throws[attacker.index] += 1;
    attacker.addMeter(RULES.meterDealt * 1.4);
    victim.addMeter(RULES.meterTaken * 0.6);

    this.fx.spark(victim.x, victim.y - 100, dir > 0 ? 0 : Math.PI, 1.5, attacker.palette, 1.2);
    this.fx.hitText(victim.x, victim.y - 176, String(damage), PALETTE.gold);
    this.fx.shake(9);
    this.fx.flashScreen(0.1, attacker.palette.rgb);
    this.sound.play('heavy', 1.2);
    this.hitstop = Math.max(this.hitstop, 0.09);

    this.lastHit = {
      key: 'throw', label: 'THROW', damage, combo: attacker.combo, juggle: 0, wall: false,
      attacker: attacker.index, attackerSkeleton: attacker.skeleton,
      defenderSkeleton: victim.skeleton, x: victim.x, y: victim.y - 100, time: this.time,
    };

    if (victim.health <= 0) this.knockOut(victim, attacker, false);
  }

  onThrowWhiff(attacker) {
    this.fx.callout(attacker.x, attacker.y - 196, 'WHIFF', 'rgba(200,220,235,0.9)', 14);
    this.sound.play('whiff', 0.5);
  }

  onSuperStart(hero) {
    this.mode = 'super';
    this.modeTime = 0;
    this.superTime = 0;
    this.superHero = hero;
    this.hitstop = 0;
    const opponent = this.other(hero);
    this.fx.superBurst(hero.x, hero.y - 98, hero.palette);
    this.sound.play('super');
    this.stats.supers[hero.index] += 1;
    opponent.facing = hero.x >= opponent.x ? 1 : -1;
  }

  onSuperEnd(hero) {
    if (this.superHero === hero) this.superHero = null;
    if (this.mode === 'super') {
      this.mode = 'fight';
      this.modeTime = 0;
    }
    this.fx.flashScreen(0.12, hero.palette.rgb);
  }

  onWallBounce(fighter, side) {
    const info = this.stageInfo;
    this.fx.wallHit(side, info.barrier);
    this.sound.play('wall');
    this.stats.walls[fighter.index] += 1;
    this.fx.callout(fighter.x + (side === 'left' ? 60 : -60), fighter.y - 186, 'WALL BOUNCE', '#ffffff', 16);
    if (this.lastHit) this.lastHit.wall = true;
  }

  timeUp() {
    const [a, b] = this.fighters;
    if (Math.abs(a.health - b.health) < 0.5) {
      this.mode = 'ko';
      this.koTime = 0;
      this.drawRound = true;
      this.koTitle = 'DRAW';
      this.koSub = 'NO POINT AWARDED — REPLAY';
      this.koWinner = null;
      this.koLoser = null;
      this.sound.play('bell');
      return;
    }
    const winner = a.health > b.health ? a : b;
    const loser = this.other(winner);
    this.mode = 'ko';
    this.koTime = 0;
    this.koWinner = winner;
    this.koLoser = loser;
    this.superHero = null;
    this.drawRound = false;
    this.koTitle = 'TIME UP';
    this.koSub = winner.palette.name + ' TAKES THE ROUND ON HEALTH';
    this.wins[winner.index] += 1;
    winner.state = 'win';
    winner.stateTime = 0;
    loser.state = 'idle';
    this.fx.shake(6);
    this.sound.play('bell');
    if (this.wins[winner.index] >= RULES.winsNeeded) this.matchWinner = winner.index;
  }

  knockOut(loser, winner, chip = false) {
    this.hitstop = Math.max(this.hitstop, 0.11);
    loser.health = 0;
    loser.state = 'ko';
    loser.stateTime = 0;
    loser.hitstun = 0;
    loser.blockstun = 0;
    loser.attack = null;
    loser.grabbedBy = null;
    loser.vx = (Math.sign(loser.x - winner.x) || winner.facing) * 300;
    loser.vy = -420;
    loser.onGround = false;
    loser.combo = 0;
    this.mode = 'ko';
    this.koTime = 0;
    this.koWinner = winner;
    this.koLoser = loser;
    this.superHero = null;
    this.drawRound = false;
    this.koTitle = 'K.O.';
    this.koSub = chip ? 'GUARD BROKEN — ' + winner.palette.name + ' WINS THE ROUND' : winner.palette.name + ' WINS THE ROUND';
    winner.state = 'win';
    winner.stateTime = 0;
    this.wins[winner.index] += 1;
    if (this.wins[winner.index] >= RULES.winsNeeded) this.matchWinner = winner.index;
    this.fx.burst(loser.x, loser.y - 110, [winner.palette.core, '#ffffff', PALETTE.gold, winner.palette.mid], 56);
    this.fx.flashScreen(0.6, winner.palette.rgb);
    this.fx.shake(17);
    this.sound.play('ko');
    this.modeTime = 0;
  }

  rematch() {
    this.startMatch();
  }

  toTitle() {
    this.seedTitle();
  }

  compileStats() {
    const out = [];
    for (const f of this.fighters) {
      out.push({
        name: f.palette.name,
        color: f.palette.core,
        damage: this.stats.damage[f.index],
        hits: this.stats.hits[f.index],
        blocks: this.stats.blocks[f.index],
        supers: this.stats.supers[f.index],
        throws: this.stats.throws[f.index],
        juggles: this.stats.juggles[f.index],
        walls: this.stats.walls[f.index],
        maxCombo: this.stats.maxCombo[f.index],
      });
    }
    return out;
  }

  onWhiff(fighter, key) {
    this.sound.play('whiff', 0.4);
    fighter.addMeter(RULES.meterWhiff);
  }

  onJump(fighter) {
    this.sound.play('jump');
    this.fx.particles.push({
      kind: 'ember', x: fighter.x, y: GROUND_Y - 4, vx: (Math.random() - 0.5) * 90, vy: -40,
      life: 0.3, max: 0.3, size: 2.5, color: fighter.palette.core, rgb: fighter.palette.rgb, drag: 0.9, gravity: 0,
    });
  }

  onDash(fighter) {
    this.sound.play('dash');
    this.fx.pushGhost(fighter.skeleton, fighter.palette.core, fighter.palette.rgb);
    this.fx.shake(1.2);
  }

  onStartAttack(fighter, key) {
    // handled at the active frame; kept for symmetry and future feints
  }
}

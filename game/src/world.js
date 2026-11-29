// world.js - the match: rounds, the clock, best-of-three pips, hit resolution,
// block chip damage, combos, KO and the rematch flow. Owns both fighters and the FX.

import { MOVES, RULES, PALETTE, ARENA, GROUND_Y } from './config.js';
import { Fighter } from './fighter.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Match {
  constructor(input) {
    this.input = input;
    this.sound = new Sound();
    this.fx = new FX();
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
    this.stats = { damage: [0, 0], hits: [0, 0], blocks: [0, 0] };
    this.seedTitle();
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
    this.fx.reset();
    this.stats = { damage: [0, 0], hits: [0, 0], blocks: [0, 0] };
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
    this.stats = { damage: [0, 0], hits: [0, 0], blocks: [0, 0] };
    this.fx.reset();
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
    this.koTime = 0;
    this.fightFlash = 0;
    this.drawRound = false;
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
    this.time += dt;
    this.modeTime += dt;
    this.fightFlash = Math.max(0, this.fightFlash - dt);
    this.fx.step(dt * (this.hitstop > 0 ? 0.08 : 1));

    if (this.mode === 'title') {
      for (const f of this.fighters) f.update(dt, this);
      this.resolvePush();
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
      if (attacker.state !== 'attack' || !attacker.attack || attacker.attack.hit) continue;
      if (attacker.attackPhase() !== 'active') continue;
      const move = MOVES[attacker.attack.key];
      const defender = this.other(attacker);
      if (defender.state === 'ko') continue;
      const forward = (defender.x - attacker.x) * attacker.facing;
      const hitTop = attacker.y + move.hitY - move.hitH / 2;
      const hitBottom = attacker.y + move.hitY + move.hitH / 2;
      const hurt = defender.hurtbox();
      const vertical = hitTop < hurt.y + hurt.h && hitBottom > hurt.y;
      if (forward > -12 && forward < move.reach + 26 && vertical) {
        attacker.attack.hit = true;
        this.applyHit(attacker, defender, move);
        if (this.mode !== 'fight') break;
      }
    }
  }

  applyHit(attacker, defender, move) {
    const dir = Math.sign(defender.x - attacker.x) || attacker.facing;
    const contactX = defender.x - dir * 30;
    const contactY = defender.y + move.hitY * 0.9;
    const blocked = defender.state === 'block' && defender.onGround;

    if (blocked) {
      const chip = Math.max(RULES.minChip, Math.round(move.damage * RULES.blockChip));
      defender.health = Math.max(0, defender.health - chip);
      defender.blockstun = 0.16;
      defender.guardFlash = 1;
      defender.vx = dir * move.knockback * 0.3;
      defender.health = defender.health;
      this.fx.blockSpark(contactX, contactY, dir > 0 ? 0 : Math.PI, move.spark);
      this.fx.hitText(contactX, contactY - 26, 'BLOCK', '#9fe8ff');
      this.sound.play('block');
      this.stats.blocks[defender.index] += 1;
      this.hitstop = Math.max(this.hitstop, move.hitstop * 0.55);
      if (defender.health <= 0) this.knockOut(defender, attacker, true);
      return;
    }

    const scale = Math.max(0.55, move.comboScale ** attacker.combo);
    const damage = Math.max(1, Math.round(move.damage * scale));
    defender.health = Math.max(0, defender.health - damage);
    defender.hitstun = move.hitstun;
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
    defender.combo = 0;
    defender.comboTimer = 0;

    attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
    attacker.comboTimer = RULES.comboWindow;
    attacker.maxCombo = Math.max(attacker.maxCombo, attacker.combo);
    attacker.damageDealt += damage;
    this.stats.damage[attacker.index] += damage;
    this.stats.hits[attacker.index] += 1;

    this.fx.spark(contactX, contactY, dir > 0 ? 0 : Math.PI, move.spark, attacker.palette, 1);
    this.fx.hitText(defender.x, defender.y - 158, String(damage), attacker.combo >= 3 ? PALETTE.gold : '#ffffff');
    this.fx.shake(3.4 * move.spark);
    this.fx.flashScreen(0.07 + move.spark * 0.035, attacker.palette.rgb);
    this.sound.play(move.sound, move.spark);
    this.hitstop = Math.max(this.hitstop, move.hitstop);

    if (defender.health <= 0) this.knockOut(defender, attacker, false);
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
    loser.vx = (Math.sign(loser.x - winner.x) || winner.facing) * 300;
    loser.vy = -420;
    loser.onGround = false;
    loser.combo = 0;
    this.mode = 'ko';
    this.koTime = 0;
    this.koWinner = winner;
    this.koLoser = loser;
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

  onWhiff(fighter, key) {
    this.sound.play('whiff', 0.4);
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

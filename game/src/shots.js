// shots.js - deterministic staging for the four promo stills. Each one drives
// the real match systems (attacks, juggles, the overdrive, a knockout), then
// freezes the clock so the screenshot tool captures that exact frame.
// Reached with ?shot=<name>.

import { GROUND_Y } from './config.js';

const STEPS = 1 / 60;

function settle(world, frames) {
  for (let i = 0; i < frames; i += 1) world.update(STEPS);
}

export function stageShot(world, name) {
  const [p1, p2] = world.fighters;

  if (name === 'title') {
    world.seedTitle();
    p1.x = 312;
    p2.x = 648;
    p1.facing = 1;
    p2.facing = -1;
    p1.meter = 100;
    p1.meterReady = true;
    p2.meter = 62;
    p1.snapPose(p1.idlePose());
    p2.snapPose(p2.idlePose());
    world.time = 3.4;
    world.freeze = true;
    return;
  }

  world.seedTitle();
  world.mode = 'fight';
  world.modeTime = 0;
  world.round = 1;
  world.stage = 0;
  world.timer = 47;
  world.wins = [1, 0];
  p1.reset(372, 1);
  p2.reset(502, -1);
  p1.health = 82;
  p1.ghostHealth = 90;
  p2.health = 54;
  p2.ghostHealth = 70;
  p1.meter = 78;
  p2.meter = 34;
  p1.snapPose(p1.idlePose());
  p2.snapPose(p2.idlePose());
  world.fx.reset();

  if (name === 'fight') {
    // p1 launches a kick into an airborne p2: the still reads as a juggle
    p1.x = 468;
    p2.x = 566;
    p2.y = GROUND_Y - 96;
    p2.vy = -60;
    p2.onGround = false;
    p2.state = 'hitstun';
    p2.hitstun = 0.3;
    p1.combo = 2;
    p1.comboTimer = 0.7;
    p1.juggle = 2;
    p1.juggleTimer = 0.9;
    p1.startAttack('kick');
    settle(world, 9);
    p2.flash = 0.06;
    p1.snapPose(p1.attackPose('kick', 'active'));
    p1.vx = 0;
    p2.snapPose(p2.hitstunPose());
    world.fx.flash = 0.04;
    world.fx.step(0.02);
    world.timer = 47;
    world.freeze = true;
    return;
  }

  if (name === 'super') {
    // the overdrive charge: meter full, world frozen, letterbox up
    p1.x = 402;
    p2.x = 604;
    p1.meter = 100;
    p1.meterReady = true;
    p1.facing = 1;
    p2.facing = -1;
    world.superHero = null;
    p1.startSuper(world);
    settle(world, 34);
    p1.snapPose(p1.superChargePose());
    p1.vx = 0;
    world.timer = 52;
    world.freeze = true;
    return;
  }

  if (name === 'win') {
    // a rooftop finish: two rounds to one, last hit stored for the replay panel
    world.round = 3;
    world.stage = 1;
    world.wins = [1, 1];
    world.timer = 31;
    p1.x = 386;
    p2.x = 548;
    p1.health = 58;
    p1.ghostHealth = 58;
    p2.health = 6;
    p2.ghostHealth = 6;
    p1.meter = 100;
    p1.startAttack('heavy');
    settle(world, 80);
    if (world.mode !== 'ko') {
      world.knockOut(p2, p1, false);
      world.koTime = 0.4;
      world.lastHit = {
        key: 'heavy', label: 'HEAVY', damage: 13, combo: 4, juggle: 0, wall: true,
        attacker: 0, attackerSkeleton: p1.skeleton, defenderSkeleton: p2.skeleton,
        x: p2.x - 30, y: p2.y - 100, time: world.time,
      };
    }
    world.wins = [2, 1];
    world.matchWinner = 0;
    world.mode = 'matchEnd';
    world.modeTime = 0;
    world.timer = 31;
    p1.x = 196;
    p1.facing = 1;
    p1.state = 'win';
    p1.health = 58;
    p1.ghostHealth = 58;
    p1.combo = 0;
    p1.comboTimer = 0;
    p1.maxCombo = 5;
    p1.damageDealt = 138;
    p1.meter = 46;
    p1.snapPose(p1.winPose());
    p2.x = 806;
    p2.y = GROUND_Y;
    p2.state = 'ko';
    p2.health = 0;
    p2.ghostHealth = 0;
    p2.combo = 0;
    p2.comboTimer = 0;
    p2.snapPose(p2.koPose());
    world.stats = {
      damage: [138, 74], hits: [12, 8], blocks: [3, 2],
      supers: [1, 0], throws: [2, 1], juggles: [3, 1], walls: [2, 0], maxCombo: [5, 3],
    };
    world.fx.reset();
    world.fx.confettiBurst(960, 540, [p1.palette.core, '#ffffff', '#ffd166', p1.palette.mid], 150);
    for (let i = 0; i < 90; i += 1) world.fx.step(1 / 60);
    world.freeze = true;
  }
}

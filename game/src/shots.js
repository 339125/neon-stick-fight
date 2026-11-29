// shots.js - deterministic staging for the four promo stills. Each one drives the
// real match systems (attacks, hit resolution, knockout, poses), then freezes the
// clock so the screenshot tool can capture the exact frame. Reached with ?shot=<name>.

import { GROUND_Y } from './config.js';

const STEPS = 1 / 60;

export function stageShot(world, name) {
  const [p1, p2] = world.fighters;

  if (name === 'title') {
    world.seedTitle();
    p1.x = 312;
    p2.x = 648;
    p1.facing = 1;
    p2.facing = -1;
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
  world.timer = 47;
  world.wins = [1, 0];
  p1.reset(372, 1);
  p2.reset(502, -1);
  p1.health = 82;
  p1.ghostHealth = 90;
  p2.health = 54;
  p2.ghostHealth = 70;
  p1.snapPose(p1.idlePose());
  p2.snapPose(p2.idlePose());
  world.fx.reset();

  if (name === 'fight') {
    p1.combo = 2;
    p1.comboTimer = 0.7;
    p1.startAttack('kick');
    let landed = false;
    for (let i = 0; i < 40; i += 1) {
      world.update(STEPS);
      if (world.hitstop > 0) { landed = true; break; }
    }
    if (landed) {
      p2.snapPose(p2.hitstunPose());
      p2.x -= 2;
      p2.vx = 0;
      p2.flash = 0.08;
    }
    p1.snapPose(p1.attackPose('kick', 'active'));
    p1.vx = 0;
    world.fx.flash = 0.04;
    world.fx.step(0.02);
    world.timer = 47;
    world.freeze = true;
    return;
  }

  if (name === 'ko') {
    world.wins = [1, 1];
    world.timer = 52;
    p1.health = 46;
    p1.ghostHealth = 64;
    p2.health = 9;
    p2.ghostHealth = 9;
    p1.startAttack('heavy');
    for (let i = 0; i < 90; i += 1) {
      world.update(STEPS);
      if (world.mode === 'ko' && world.koTime > 0.36) break;
    }
    if (world.mode !== 'ko') {
      world.knockOut(p2, p1, false);
      world.koTime = 0.4;
    }
    p1.x = 296;
    p2.x = 738;
    p2.y = GROUND_Y;
    p2.flash = 0;
    p2.vx = 0;
    p1.vx = 0;
    p2.snapPose(p2.koPose());
    p1.snapPose(p1.winPose());
    world.fx.flash = 0.05;
    world.fx.particles.length = 0;
    world.fx.rings.length = 0;
    world.fx.texts.length = 0;
    world.fx.burst(p2.x, p2.y - 78, [p1.palette.core, '#ffffff', '#ffd166'], 26);
    world.fx.step(0.05);
    world.timer = 52;
    world.freeze = true;
    return;
  }

  if (name === 'win') {
    world.wins = [2, 1];
    world.matchWinner = 0;
    world.mode = 'matchEnd';
    world.modeTime = 0;
    world.timer = 47;
    p1.x = 126;
    p1.facing = 1;
    p1.state = 'win';
    p1.health = 46;
    p1.ghostHealth = 46;
    p1.combo = 0;
    p1.comboTimer = 0;
    p1.maxCombo = 5;
    p1.damageDealt = 132;
    p1.snapPose(p1.winPose());
    p2.x = 800;
    p2.y = GROUND_Y;
    p2.state = 'ko';
    p2.health = 0;
    p2.ghostHealth = 0;
    p2.combo = 0;
    p2.comboTimer = 0;
    p2.snapPose(p2.koPose());
    world.stats = { damage: [132, 88], hits: [11, 7], blocks: [2, 3] };
    world.fx.reset();
    world.fx.confettiBurst(960, 540, [p1.palette.core, '#ffffff', '#ffd166', p1.palette.mid], 150);
    for (let i = 0; i < 100; i += 1) world.fx.step(1 / 60);
    world.freeze = true;
  }
}

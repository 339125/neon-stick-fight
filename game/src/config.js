// config.js - the numbers every other module reads: arena, physics, fight rules,
// move frame data and the two neon palettes. Tuning lives here, not in the loop.

export const DESIGN = { width: 960, height: 540 };
// The backbuffer is 1.5x the design size: crisp at 720p and cheap to fill.
export const RENDER_SCALE = 1.5;
export const GROUND_Y = 462;
export const ARENA = { left: 54, right: 906 };

export const PHYSICS = {
  gravity: 2450,
  walkSpeed: 244,
  airControl: 0.62,
  jumpVelocity: -860,
  dashSpeed: 690,
  dashTime: 0.14,
  dashCooldown: 0.42,
  friction: 0.86,
  airFriction: 0.985,
  pushRadius: 46,
};

export const RULES = {
  maxHealth: 100,
  roundSeconds: 60,
  winsNeeded: 2,
  introTime: 1.9,
  koHold: 2.7,
  comboWindow: 0.85,
  blockChip: 0.18,
  minChip: 1,
};

// Frame data is in seconds. reach is measured from the fighter's centre.
// jab is short and fast, heavy is slower but hits harder, kick is the long poke,
// air is the falling jump-in attack.
export const MOVES = {
  jab: {
    label: 'JAB', startup: 0.055, active: 0.055, recovery: 0.115,
    damage: 6, reach: 74, hitY: -126, hitH: 46, hitstun: 0.2,
    knockback: 120, lift: 0, hitstop: 0.045, spark: 0.75, sound: 'jab',
    comboScale: 0.9,
  },
  heavy: {
    label: 'HEAVY', startup: 0.16, active: 0.06, recovery: 0.3,
    damage: 13, reach: 92, hitY: -118, hitH: 58, hitstun: 0.34,
    knockback: 330, lift: -150, hitstop: 0.09, spark: 1.35, sound: 'heavy',
    comboScale: 0.82,
  },
  kick: {
    label: 'KICK', startup: 0.115, active: 0.085, recovery: 0.245,
    damage: 10, reach: 118, hitY: -104, hitH: 48, hitstun: 0.27,
    knockback: 250, lift: -40, hitstop: 0.07, spark: 1.05, sound: 'kick',
    comboScale: 0.86,
  },
  air: {
    label: 'JUMP', startup: 0.05, active: 0.32, recovery: 0.08,
    damage: 11, reach: 84, hitY: -72, hitH: 70, hitstun: 0.3,
    knockback: 210, lift: 40, hitstop: 0.065, spark: 1.1, sound: 'kick',
    comboScale: 0.88,
  },
};

export const PALETTE = {
  p1: {
    name: 'PLAYER 1', tag: 'P1', alias: 'CYAN',
    core: '#57f6ff', mid: '#18d8ef', deep: '#0a7f96',
    rgb: '87,246,255', rgbMid: '24,216,239',
    barA: '#a9fbff', barB: '#18d8ef', barC: '#076b8c',
    glow: 'rgba(87,246,255,0.85)',
  },
  p2: {
    name: 'PLAYER 2', tag: 'P2', alias: 'MAGENTA',
    core: '#ff7bf2', mid: '#f52fd0', deep: '#8f137d',
    rgb: '255,123,242', rgbMid: '245,47,208',
    barA: '#ffd0fa', barB: '#f52fd0', barC: '#7a0f6b',
    glow: 'rgba(255,123,242,0.85)',
  },
  ink: '#05070e',
  paper: '#eaf6ff',
  gold: '#ffd166',
  red: '#ff4d6d',
};

export const FONT = "'DejaVu Sans', 'Segoe UI', Arial, sans-serif";
export const FONT_MONO = "'DejaVu Sans Mono', 'SFMono-Regular', Consolas, monospace";

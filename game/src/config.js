// config.js - the numbers every other module reads: arena, physics, fight rules,
// move frame data, the super meter, the throw, the stage list and the two neon
// palettes. Tuning lives here, never in the loop.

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
  // wall bounce: a launched fighter that reaches a stage edge fast enough
  // rebounds off the energy barrier instead of sticking to it.
  wallBounce: 0.46,
  wallBounceMin: 250,
  superDash: 640,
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
  // super meter: built by landing, taking and blocking hits, spent in full on
  // one cinematic overdrive.
  meterMax: 100,
  meterDealt: 9,
  meterTaken: 6,
  meterBlocked: 3.5,
  meterWhiff: 1.4,
  superCost: 100,
  superFreeze: 0.9,
  // a juggled body floats a little longer than gravity alone would allow
  juggleGravity: 0.82,
  juggleLift: 150,
  juggleWindow: 1.15,
  throwRange: 88,
  throwHold: 0.24,
  throwToss: 0.42,
  // a throw that whiffs leaves the attacker open for this long
  throwWhiff: 0.42,
};

// Frame data is in seconds. reach is measured from the fighter's centre.
// jab is short and fast, heavy is slower but hits harder, kick is the long poke,
// air is the falling jump-in attack, throw is the unblockable grab and super is
// the three-hit overdrive that spends a full meter.
export const MOVES = {
  jab: {
    label: 'JAB', startup: 0.055, active: 0.055, recovery: 0.115,
    damage: 6, reach: 74, hitY: -126, hitH: 46, hitstun: 0.2,
    knockback: 120, lift: 0, hitstop: 0.045, spark: 0.75, sound: 'jab',
    comboScale: 0.9, meter: 1,
  },
  heavy: {
    label: 'HEAVY', startup: 0.16, active: 0.06, recovery: 0.3,
    damage: 13, reach: 92, hitY: -118, hitH: 58, hitstun: 0.34,
    knockback: 330, lift: -150, hitstop: 0.09, spark: 1.35, sound: 'heavy',
    comboScale: 0.82, meter: 1.1,
  },
  kick: {
    label: 'KICK', startup: 0.115, active: 0.085, recovery: 0.245,
    damage: 10, reach: 118, hitY: -104, hitH: 48, hitstun: 0.27,
    knockback: 250, lift: -40, hitstop: 0.07, spark: 1.05, sound: 'kick',
    comboScale: 0.86, meter: 1,
  },
  air: {
    label: 'JUMP', startup: 0.05, active: 0.32, recovery: 0.08,
    damage: 11, reach: 84, hitY: -72, hitH: 70, hitstun: 0.3,
    knockback: 210, lift: 40, hitstop: 0.065, spark: 1.1, sound: 'kick',
    comboScale: 0.88, meter: 1.1,
  },
  throw: {
    label: 'THROW', startup: 0.14, active: 0.12, recovery: 0.34,
    damage: 8, reach: 80, hitY: -112, hitH: 108, hitstun: 0.5,
    knockback: 300, lift: -420, hitstop: 0.1, spark: 1.2, sound: 'throw',
    comboScale: 0.8, meter: 1.3,
  },
  super: {
    label: 'SUPER', startup: 0.9, active: 0.42, recovery: 0.34,
    damage: 12, reach: 126, hitY: -112, hitH: 132, hitstun: 0.44,
    knockback: 470, lift: -320, hitstop: 0.045, spark: 1.9, sound: 'super',
    comboScale: 0.94, meter: 0, multi: 0.11, hits: 3,
  },
};

// Two stage skins. Round one fights on the docks, round two on the rooftop,
// a deciding round returns to the docks with the lights hotter.
export const STAGES = [
  {
    id: 'docks',
    name: 'NEON DOCKS',
    tag: 'SECTOR 07',
    sky: ['#060a14', '#080d19', '#0a1020', '#04060c'],
    fog: ['24,216,239', '245,47,208'],
    edge: ['87,246,255', '255,123,242'],
    grid: '120,200,255',
    barrier: '87,246,255',
  },
  {
    id: 'roof',
    name: 'SKYLINE ROOF',
    tag: 'SECTOR 12',
    sky: ['#160a1e', '#1d0d26', '#241028', '#0a0610'],
    fog: ['255,140,90', '255,47,150'],
    edge: ['255,183,94', '255,84,170'],
    grid: '255,170,140',
    barrier: '255,140,90',
  },
];

export const SETTINGS = {
  muted: false,
  showHints: true,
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

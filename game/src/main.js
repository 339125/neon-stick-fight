// main.js - boots the canvas, letterboxes the 960x540 stage, runs a fixed 60 Hz
// simulation with a render every frame, and routes pause / restart / mute /
// confirm plus the screen-reader announcements for rounds, overdrives and KOs.

import { DESIGN, RENDER_SCALE } from './config.js';
import { Input } from './input.js';
import { Match } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.getElementById('status');

canvas.width = Math.round(DESIGN.width * RENDER_SCALE);
canvas.height = Math.round(DESIGN.height * RENDER_SCALE);
ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);

const input = new Input();
input.attach(window);

const world = new Match(input);
input.onFirstGesture = () => {
  world.sound.unlock();
  world.sound.setMuted(world.settings.muted);
};

let paused = false;
let lastMode = world.mode;
let lastStage = world.stage;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(world, shot);
  world.freeze = true;
}

function fit() {
  const scale = Math.min(window.innerWidth / DESIGN.width, window.innerHeight / DESIGN.height);
  canvas.style.width = Math.round(DESIGN.width * scale) + 'px';
  canvas.style.height = Math.round(DESIGN.height * scale) + 'px';
}
window.addEventListener('resize', fit);
fit();

function announce(text) {
  if (status) status.textContent = text;
}

function toggleMute() {
  world.settings.muted = !world.settings.muted;
  world.sound.setMuted(world.settings.muted);
  announce(world.settings.muted ? 'Sound off.' : 'Sound on.');
}

function handleInterface() {
  if (input.uiPressed('mute')) toggleMute();

  if (input.uiPressed('pause')) {
    if (world.mode === 'title') {
      // nothing to pause on the attract screen
    } else if (world.mode === 'matchEnd') {
      world.toTitle();
      paused = false;
    } else {
      paused = !paused;
      world.sound.play('select');
    }
  }
  if (paused) {
    if (input.uiPressed('restart')) {
      paused = false;
      world.startMatch();
    }
    if (input.uiPressed('debug') || (input.uiPressed('pause') && world.mode === 'title')) {
      paused = false;
      world.toTitle();
    }
    return;
  }
  if (input.uiPressed('restart')) {
    paused = false;
    world.startMatch();
    return;
  }
  if (input.uiPressed('confirm')) {
    if (world.mode === 'title' || world.mode === 'matchEnd') {
      paused = false;
      world.startMatch();
      world.sound.play('select');
    }
  }
}

const STEP = 1 / 60;
let accumulator = 0;
let previous = performance.now();
let ready = false;

function frame(now) {
  const realDt = Math.min(0.06, (now - previous) / 1000);
  previous = now;

  if (!shot && !world.freeze) handleInterface();

  if (!paused && !world.freeze) {
    accumulator += realDt;
    let steps = 0;
    while (accumulator >= STEP && steps < 4) {
      world.update(STEP);
      accumulator -= STEP;
      steps += 1;
    }
  } else {
    accumulator = 0;
  }

  render(ctx, world, { paused });

  if (world.mode !== lastMode) {
    lastMode = world.mode;
    if (world.mode === 'fight' && world.round === 1) announce('Round 1. Fight.');
    if (world.mode === 'super' && world.superHero) announce(world.superHero.palette.alias + ' overdrive.');
    if (world.mode === 'ko') announce(world.koTitle + '. ' + (world.koSub || ''));
    if (world.mode === 'matchEnd') {
      const winner = world.fighters[world.matchWinner];
      announce(winner.palette.name + ' wins the match, ' + world.wins[world.matchWinner] + ' to ' + world.wins[1 - world.matchWinner] + '.');
    }
  }
  if (world.stage !== lastStage) {
    lastStage = world.stage;
    if (!shot) announce(world.stageInfo.name + '.');
  }

  if (!ready) {
    ready = true;
    document.body.dataset.ready = '1';
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// A small handle for the screenshot tool and for debugging in the console.
window.__neon = { world, input, render, stageShot };

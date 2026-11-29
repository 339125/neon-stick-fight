// input.js - keyboard state for two local players, with edge-triggered presses,
// double-tap dashes, the overdrive key and the shared pause / restart / mute keys.

const CODE_TO_ACTION = {
  KeyA: ['p1', 'left'], KeyD: ['p1', 'right'], KeyW: ['p1', 'up'], KeyS: ['p1', 'down'],
  KeyF: ['p1', 'jab'], KeyG: ['p1', 'heavy'], KeyH: ['p1', 'kick'], KeyU: ['p1', 'super'],
  ArrowLeft: ['p2', 'left'], ArrowRight: ['p2', 'right'], ArrowUp: ['p2', 'up'], ArrowDown: ['p2', 'down'],
  KeyJ: ['p2', 'jab'], KeyK: ['p2', 'heavy'], KeyL: ['p2', 'kick'], KeyI: ['p2', 'super'],
};

const UI_CODES = {
  Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Backquote: 'debug',
};

export class Input {
  constructor() {
    this.held = new Set();
    this.edges = [];
    this.dash = [false, false];
    this.lastTap = [{ left: -9, right: -9 }, { left: -9, right: -9 }];
    this.ui = new Set();
    this.onFirstGesture = null;
    this.time = 0;
  }

  attach(target = window) {
    this.target = target;
    target.addEventListener('keydown', (event) => this.onKeyDown(event));
    target.addEventListener('keyup', (event) => this.onKeyUp(event));
    target.addEventListener('blur', () => this.held.clear());
    target.addEventListener('pointerdown', () => this.gesture());
    target.addEventListener('keydown', () => this.gesture(), { once: true });
  }

  gesture() {
    if (this.onFirstGesture) {
      try { this.onFirstGesture(); } catch { /* audio is optional */ }
      this.onFirstGesture = null;
    }
  }

  onKeyDown(event) {
    const code = event.code;
    if (code in CODE_TO_ACTION || code in UI_CODES) event.preventDefault();
    if (event.repeat) return;
    const mapping = CODE_TO_ACTION[code];
    this.time = performance.now() / 1000;
    if (mapping) {
      const [player, action] = mapping;
      this.held.add(player + ':' + action);
      this.edges.push(player + ':' + action);
      if (action === 'left' || action === 'right') {
        const slot = player === 'p1' ? 0 : 1;
        const since = this.time - this.lastTap[slot][action];
        if (since < 0.26) this.dash[slot] = true;
        this.lastTap[slot][action] = this.time;
      }
    } else if (code in UI_CODES) {
      this.ui.add(UI_CODES[code]);
      this.edges.push('ui:' + UI_CODES[code]);
    }
    this.gesture();
  }

  onKeyUp(event) {
    const code = event.code;
    if (code in CODE_TO_ACTION || code in UI_CODES) event.preventDefault();
    const mapping = CODE_TO_ACTION[code];
    if (mapping) this.held.delete(mapping[0] + ':' + mapping[1]);
  }

  isDown(player, action) {
    return this.held.has(player + ':' + action);
  }

  pressed(player, action) {
    return this.edges.includes(player + ':' + action);
  }

  uiPressed(action) {
    return this.ui.has(action);
  }

  takeDash(player) {
    const slot = player === 'p1' ? 0 : 1;
    const value = this.dash[slot];
    this.dash[slot] = false;
    return value;
  }

  clearAxis(player) {
    for (const action of ['left', 'right', 'up', 'down']) this.held.delete(player + ':' + action);
  }

  endFrame() {
    this.edges.length = 0;
    this.ui.clear();
  }
}

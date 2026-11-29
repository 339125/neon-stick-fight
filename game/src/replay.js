// replay.js - a short ring buffer of pose snapshots. Every simulation tick records
// both fighters' skeletons (cheap references, not copies), so the victory screen
// can play back the last second before the finishing hit as a real replay.

const DEFAULT_FRAMES = 360; // six seconds at 60 Hz

export class Replay {
  constructor(maxFrames = DEFAULT_FRAMES) {
    this.max = maxFrames;
    this.frames = [];
  }

  reset() {
    this.frames.length = 0;
  }

  /** Record one simulated tick. Skeletons are immutable snapshots, so references are safe. */
  push(t, a, b, extra) {
    this.frames.push({
      t,
      a: a.skeleton,
      b: b.skeleton,
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      ha: a.health,
      hb: b.health,
      flash: extra || 0,
    });
    if (this.frames.length > this.max) this.frames.shift();
  }

  /** The frames in [end - seconds, end], in order. */
  window(end, seconds = 1.2) {
    const from = end - seconds;
    const out = [];
    for (const f of this.frames) {
      if (f.t >= from && f.t <= end) out.push(f);
    }
    return out;
  }

  /** A frame at a normalised position in that window, clamped. */
  sample(end, k, seconds = 1.2) {
    const frames = this.window(end, seconds);
    if (frames.length === 0) return null;
    const i = Math.max(0, Math.min(frames.length - 1, Math.floor(k * frames.length)));
    return frames[i];
  }

  get length() {
    return this.frames.length;
  }
}

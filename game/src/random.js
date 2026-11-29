// random.js - a small seeded generator so particles and stage dressing are
// reproducible from one seed (screenshots and replays look the same).

export function makeRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const random = makeRandom(0x9e3779b9);

export const range = (rng, lo, hi) => lo + (hi - lo) * rng();
export const pick = (rng, list) => list[(rng() * list.length) | 0];

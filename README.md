# Neon Clash

A two-player neon fighting game that runs offline in a desktop browser from
plain static files. Two procedural stick-fighters — cyan versus magenta — meet
on a dark grid arena under a 60-second clock for the best of three rounds.

No images, fonts, libraries or network requests: every fighter, spark, grid
line and sound is generated in code.

![Neon Clash title](screenshots/1-title.png)

## Play

```
node serve.ts
```

Open <http://localhost:8080>. Press **Enter** to fight.

| | Player 1 (cyan) | Player 2 (magenta) |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Jab (fast, short) | F | J |
| Heavy (slow, hard) | G | K |
| Kick (long) | H | L |

**Esc** pauses, **R** restarts the match, **Q** leaves pause for the title.
Double-tap left or right to dash. First to two rounds wins.

## What is in the fight

- Three ranges plus a jump-in: jab reaches 74 px, heavy 92 px, kick 118 px.
- Blocking absorbs 82% of a hit but still takes chip damage and blockstun.
- Hitstop, hitstun, knockback, screen shake, afterimages and a combo counter
  with damage scaling.
- Rounds end on a KO or on health when the clock expires; the match ends with a
  win screen and a rematch.
- Procedural skeleton animation: every pose is a set of joint angles, blended
  frame by frame, so fighters bob, walk, guard, kick, reel and fall without a
  single sprite.
- WebAudio synthesises every thud, whoosh and bell at play time.

## Layout

```
main.ts               hand-in program: copies game/ and screenshots/, writes dossier.json
serve.ts              static server for local play
game/index.html       the page
game/src/config.js    tuning, frame data, palettes
game/src/input.js     keyboard state, double-tap dashes
game/src/fighter.js   fighter state machine, poses, skeleton
game/src/world.js     rounds, clock, hit resolution, combos, KO
game/src/render.js    arena, fighters, HUD, overlays, title screen
game/src/fx.js        sparks, embers, rings, shake, confetti
game/src/audio.js     WebAudio synth
game/src/shots.js     deterministic staging for the four screenshots
game/src/main.js      fixed-step loop and letterboxing
screenshots/          four 1280x720 renders of the game
```

## Hand in

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes `out/game/`, `out/screenshots/` and `out/dossier.json`.

## License

MIT. See [LICENSE](LICENSE).

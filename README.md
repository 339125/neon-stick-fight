# Neon Clash v2

A two-player neon fighting game that runs offline in a desktop browser from
plain static files. Two procedural stick-fighters — cyan versus magenta — meet
under a 60-second clock for the best of three rounds, on a dockside arena and a
rooftop above the city.

No images, fonts, libraries or network requests: every fighter, spark, stage
line, replay frame and sound is generated in code.

![Neon Clash title](screenshots/1-title.jpg)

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
| Overdrive (full meter) | U | I |
| Throw | ↓ + G | ↓ + K |

**Esc** pauses, **R** restarts the match, **Q** leaves pause for the title,
**M** toggles sound. Double-tap left or right to dash. First to two rounds wins.

## What is in the fight

- Three ranges plus a jump-in: jab reaches 74 px, heavy 92 px, kick 118 px.
- **Super meter** built by landing, taking and blocking hits. At 100 the
  fighter can spend it on a three-hit **overdrive**: the world freezes, the
  camera pushes in, letterbox bars close and an unblockable rush carries the
  attacker across the stage.
- **Throws**: down plus heavy grabs a grounded opponent (block does not stop
  it) and slams them for heavy damage; a whiffed throw leaves the attacker open.
- **Wall bounce**: a launched body that reaches a stage edge fast enough
  rebounds off the energy barrier, keeps its momentum and can be juggled again.
- **Air juggles**: hitting an airborne opponent pops them back up, extends the
  combo and is counted on the HUD.
- Two arenas rotate with the rounds: the neon docks and the skyline roof.
- Blocking absorbs most of a hit but still takes chip damage and blockstun.
- Hitstop, hitstun, knockback, screen shake, afterimages, blade arcs and a
  combo counter with damage scaling.
- The victory screen shows per-player damage, hits, best combo, supers, throws
  and juggles, plus a looping **replay** of the last hit reconstructed from a
  360-frame pose buffer.
- Procedural skeleton animation: every pose is a set of joint angles, blended
  frame by frame, so fighters bob, walk, guard, kick, throw, reel and fall
  without a single sprite.
- WebAudio synthesises every thud, whoosh, wall hit and bell at play time.

## Layout

```
main.ts               hand-in program: copies game/ and screenshots/, writes dossier.json
serve.ts              static server for local play
game/index.html       the page
game/src/config.js    tuning, frame data, meter/move rules, stages, palettes
game/src/input.js     keyboard state, double-tap dashes, overdrive keys, mute
game/src/fighter.js   fighter state machine, meter, super, throw, poses, skeleton
game/src/world.js     rounds, clock, stages, hit resolution, throws, KO, stats
game/src/stage.js     the two baked arena skins and their animated layers
game/src/render.js    arenas, fighters, HUD, super cinematic, overlays, title
game/src/fx.js        sparks, embers, rings, slashes, barriers, shake, confetti
game/src/audio.js     WebAudio synth
game/src/replay.js    pose ring buffer for the last-hit replay
game/src/shots.js     deterministic staging for the four screenshots
game/src/main.js      fixed-step loop, letterboxing, announcements
screenshots/          four 1280x720 renders of the game
```

## Hand in

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes `out/game/`, `out/screenshots/` and `out/dossier.json`, then prints a
one-line summary: source file count, screenshot count and dossier size.

## License

MIT. See [LICENSE](LICENSE).

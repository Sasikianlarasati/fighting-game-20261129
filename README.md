[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Sasikianlarasati/fighting-game-20261129/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Sasikianlarasati/fighting-game-20261129/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

# Ember Duel — Two-Player Fighting Game

Ember Duel is an original two-player fighting game: KALA vs RIMBA, best-of-3 rounds with a 60-second timer, block and punish, specials that cost meter, screen shake, and WebAudio sounds. It runs offline in a desktop browser — no libraries, no images, and no network requests.

Each round opens with a staged intro — "ROUND N", then a big "FIGHT!" with the bell — and inputs stay frozen until FIGHT!, so no round starts on a held key. Heavy hits and specials shake the screen and flash the hurt fighter red. And a fighter behind on health builds meter 50% faster on landed hits (and banks meter when taking hits), so a losing round can still turn around — the HUD tags them COMEBACK.

## The fighters

- **KALA — Ember Knight** (red/orange): heavy, slow, long sword reach, harder hits.
- **RIMBA — Storm Ranger** (teal/green): fast, short reach, quicker recovery.

## Controls

| | P1 — KALA | P2 — RIMBA |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Punch (fast, short) | F | Numpad 1 |
| Kick (slower, longer) | G | Numpad 2 |
| Special (costs 50 meter) | H | Numpad 3 |

Mouse: click **Start** / **Help** on the title screen, **Rematch** after a match. Enter/Space starts. P or Esc pauses.

## How to play

Blocking takes only 1 chip damage — then punish. Meter builds when you land hits. First to win 2 rounds takes the match.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only: `game/index.html` plus ES modules under `game/src/`. Sounds and a music loop are synthesized with WebAudio; the stage, fighters and effects are drawn on canvas. Nothing loads over the network.

## Source layout

- `game/src/config.js` — tuning numbers, colours, fighter and move data
- `game/src/fighters.js` — fighter state and move data
- `game/src/world.js` — the fight rules: physics, hitboxes, health, meter, timer, rounds, hitstop, KO slow-mo
- `game/src/input.js` — keyboard (both players) and pointer input
- `game/src/audio.js` — synthesized sound effects and music loop
- `game/src/render.js` — canvas drawing: stage, fighters, HUD, panels
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=title|fight|special|ko&seed=1`)
- `game/src/main.js` — boot, game loop, screens
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)

## Screenshots

`?shot=title|fight|special|ko` stages each scene by playing the real rules forward from a fresh world with scripted inputs, then paints it — every screenshot is a real render of the game's own code.

## License

MIT — see [LICENSE](LICENSE).

Built for the [make.fun bounty](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200) — see the competition on [make.fun](https://make.fun).

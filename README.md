# Spheresweeper

A calm minesweeper in the round: a turning sphere of hexagons and 12 pentagons. Each number counts the mines in the tiles touching it. Open every safe tile and the mines bloom.

Modelled on [Untangle](https://github.com/Nikki72581/untangle): the same modes, rewards, daily streaks, settings, themes and app setup. Built with TypeScript and Vite. Finished themes draw the sphere with WebGL 2 and the marks on a plain canvas over it; there are no runtime dependencies.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## How to play

- **Start with the glowing tile.** It is always safe and opens a patch around it. It is fixed, so a level or a daily sphere is the same board for everyone.
- **Tap** a tile to open it. **Hold** it (or right-click, or Ctrl+click) to flag a mine, or switch the button below the sphere to FLAG.
- **Tap a number** once its mines are flagged to open the rest around it.
- **Drag** to turn, pinch or scroll to zoom. Tapping a tile near the rim swings it round first, so thin tiles aren't opened by accident.
- **Compass** turns to a spot you haven't finished. **Reset view** goes back to the starting view.
- **Hint** (light bulb) lights up the next thing logic can settle and outlines the numbers that prove it. It points out a wrong flag first.
- **Undo** takes back the last opening. A mine goes back under cover with a flag on it, and its heart returns.
- **Keyboard:** arrows turn, Enter opens the middle tile, F flags it, N and P go to the next and previous unfinished tile, H is a hint, Cmd/Ctrl+Z undoes, Esc opens the menu.

**You never have to guess.** Every board is dealt until the built-in solver can finish it by logic alone.

## Modes

| Mode | Rules |
| --- | --- |
| Challenge | Three hearts and three undos per level. A mine costs a heart. |
| Zen | No hearts and unlimited undo. |
| Daily | One shared sphere per UTC date. Retries are unlimited. Builds a streak. One begun before midnight UTC can be finished the next day and counts for its own date. |
| Practice | Pick a fixed difficulty. Each one saves separately. |

A level cleared on the first try without opening a mine or using a hint is *perfect* and banks a bonus heart (up to two). Every third perfect level in a row adds an undo. Running out of hearts empties the bank. A mine counts against its level even after a restart (`mineOn` in `src/main.ts`), because the board is always the same.

## Difficulty

| Tier | Tiles | Share that are mines |
| --- | --- | --- |
| Easy | 42–92 | 15–20% |
| Medium | 92–162 | 16–20% |
| Hard | 92–162 | 20–24% |
| Expert | 162–252 | 18–24% |
| Extreme | 252 | 22–24% |

Level 1 is a 92-tile warm-up with only 9 mines. Tiers then trend upwards but vary, so a hard level can be followed by an easier one. The first tap never opens more than 40% of the sphere. To change sizes or mine counts, edit `TIERS` in `src/level.ts`; that changes which boards players get, so saves of levels in progress are dropped if the mine count no longer matches.

## Changing the graphics

- **Colors and themes:** `src/themes.ts`. Each theme lists its tile, number and flag colors for light and dark.
- **Finished artwork:** a theme with `art` in `src/themes.ts` has a 3D sphere (`src/ball.ts`), the modelled flag and plain numbers; `blooms` lists its flower pictures and `burst` is an opened mine. The pictures are in `public/art`, made by the scripts in `docs/art`. Garden, Classic Paper, Woodland Cabin, Winter Frost and Candy Shop are done. Without WebGL 2, or until the pictures load, the tiles are drawn flat in the theme's `light` and `dark` colors.
- **Flag, mine, numbers and blooms:** `src/art.ts`. Each is a small drawing on a tile 100 units wide.
- **Scenery behind the sphere:** the end of the Untangle part of `src/style.css`, set by `data-look`.
- **Feel of turning and holding:** the constants at the top of `src/sphere-view.ts` (`GLIDE`, `HOLD_MS`, `RIM`).

## Code layout

- `src/more-games.js`, `src/more-games.css`: the small picture of a sibling game beside the progress bar, the line that sometimes shows on a finished level's card (its wording and how often), and the menu's link to cozyhillgames.com. The same in all five games
- `src/sphere.ts`: the hexagons and pentagons, and which tiles touch
- `src/level.ts`: board generator, solver and difficulty
- `src/ball.ts`: the 3D sphere for finished themes
- `src/sphere-view.ts`: drawing, turning, zoom and touch
- `src/describe.ts`: what screen readers hear about each tile
- `src/art.ts`, `src/themes.ts`: pictures and colors
- `src/main.ts`: game rules, menu, header, saving
- `src/rewards.ts`, `src/daily.ts`, `src/feedback.ts`, `src/pwa.ts`: shared with Untangle, with small changes

## Tests

`npm test` plays levels 1–300, two years of daily spheres and 60 practice spheres per tier with the solver, checking every step against the real mines. It also covers rewards, daily streaks and the move to the new address.

## Install and deploy

**The new address:** players on the old address (spheresweeper.vercel.app) are taken to spheresweeper.cozyhillgames.com with their progress. `public/move-home.js` does this before the game starts, and never replaces further progress with less. The old saves stay where they are as a backup, and copies installed on a home screen are left alone.

It is an installable app that works offline, set up like Untangle: `public/manifest.webmanifest`, `public/sw.js` and `src/pwa.ts`. The service worker only runs in a production build (`npm run build && npm run preview`).

Import the GitHub repo at vercel.com/new; it detects Vite. Icons are in `public/icons/` (`icon.svg` is the source).

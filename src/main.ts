import { cozyGate, cozyLevelDone } from './cozy';
import './style.css';
import './more-games.css';
import './menu.css';
import { drawHow } from './how.ts';
import { completedDates, dailyDate, dayName, nextDailyTime, dailyStats, dailyToOpen } from './daily.ts';
import { describeOpening, describeTile, unfinished } from './describe.ts';
import { Feedback } from './feedback.ts';
import { deduce, flood, generateDailyLevel, generateLevel, generatePracticeLevel } from './level.ts';
import type { Difficulty, Level } from './level.ts';
import { setupPwa } from './pwa.ts';
import { setupAnalytics } from './analytics.ts';
import { BASE_HEARTS, BASE_UNDOS, MAX_BONUS_HEARTS, MAX_BONUS_UNDOS, STREAK_FOR_UNDO, celebrationTier, failLevel, finishLevel, parseRewards, rewardMessage } from './rewards.ts';
import type { LevelResult, RunRewards, Tier } from './rewards.ts';
import { SphereView, validTurn } from './sphere-view.ts';
import type { Board } from './sphere-view.ts';
import { dot } from './sphere.ts';
import type { V3 } from './sphere.ts';
import { LOOKS, lookById } from './themes.ts';
import type { Look } from './themes.ts';

const KEY = 'spheresweeper.';
const SAVE_VERSION = 1;
const HINT_REST_MS = 1500;
const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert', 'extreme'];
/** Messages read as ordinary writing, not capitals. */
const sentence = (text: string) => text.toLowerCase().replace(/(^|· )([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
const MODES = ['challenge', 'zen', 'daily', 'practice'] as const;
type PlayMode = (typeof MODES)[number];
type ThemePref = 'auto' | 'light' | 'dark';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const buttons = (id: string) => [...$(id).querySelectorAll<HTMLButtonElement>('button')];
const HEART_SVG =
  '<svg class="heart" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.8 8.2 3 4.5 6.6 4.5c2.2 0 3.7 1.3 5.4 3.2 1.7-1.9 3.2-3.2 5.4-3.2 3.6 0 5.8 3.7 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>';

/** One opening: what it uncovered, the flags it cleared, the mines it hit, and the hearts before it. */
interface Move { tiles: number[]; flags: number[]; hits: number[]; hearts: number }

/** An in-progress level, saved after every move and when the app is closed. */
interface Save {
  v: number;
  level: number;
  mines: number; // to check the saved level still matches the generator
  open: string;  // one 0 or 1 per tile
  flag: string;
  hit: string;
  hearts: number;
  undosLeft: number;
  maxHearts: number;
  maxUndos: number;
  clean: boolean;
  /** A hint was used this attempt. Missing in older saves. */
  hinted?: boolean;
  history: Move[];
  turn: unknown;
}

const store = {
  read(k: string): string | null { try { return localStorage.getItem(KEY + k); } catch { return null; } },
  write(k: string, v: string) { try { localStorage.setItem(KEY + k, v); } catch { /* private mode or full */ } },
  get<T>(k: string): T | null { try { const v = localStorage.getItem(KEY + k); return v === null ? null : (JSON.parse(v) as T); } catch { return null; } },
  set(k: string, v: unknown) { this.write(k, JSON.stringify(v)); },
  remove(k: string) { try { localStorage.removeItem(KEY + k); } catch { /* private mode */ } },
};
const bits = (a: boolean[]) => a.map((x) => (x ? '1' : '0')).join('');
const unbits = (s: string) => [...s].map((c) => c === '1');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

class Game {
  private view = new SphereView($<HTMLCanvasElement>('scene'));
  private feedback = new Feedback();

  level!: Level;
  board!: Board;
  private history: Move[] = [];
  private hearts = BASE_HEARTS;
  private undosLeft = BASE_UNDOS;
  private maxHearts = BASE_HEARTS;
  private maxUndos = BASE_UNDOS;
  /** True until the player opens a mine this level (undo does not wash it out). */
  private clean = true;
  /** A hint was used on this attempt, so it can't be perfect. Restarting clears it, as in the other games. */
  private hinted = false;
  /** Per run, the level a mine was opened on. It outlasts restarts, so only a clean first try is perfect. */
  private mineOn = new Map<string, number>();
  private over = false;
  private tapMode: 'open' | 'flag' = 'open';
  /** Spots the compass has already shown. */
  private found: V3[] = [];

  private mode: PlayMode = MODES.find((m) => m === store.read('mode')) ?? 'challenge';
  private practiceTier: Difficulty = DIFFICULTIES.find((d) => d === store.read('practice.difficulty')) ?? 'easy';
  private look: Look = lookById(store.read('look'));
  private themePref: ThemePref = (['light', 'dark'] as const).find((t) => t === store.read('theme')) ?? 'auto';
  private contrast = store.read('numbers') === 'contrast';
  private showEffects = store.read('effects') !== 'off';
  private dailyDay = dailyDate();
  private completed = new Set(completedDates(store.get<unknown>('daily.v1.completed')));
  private guideStep = 0;
  private guideSeen = store.read('guideSeen') === 'yes';
  private darkDevice = matchMedia('(prefers-color-scheme: dark)');
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private doneTimer = 0;
  private hintCooldown = 0;
  private messageTimer = 0;

  constructor() {
    this.view.canPlay = () => this.canPlay();
    this.view.onPress = (tile, kind) => this.press(tile, kind === 'hold' ? 'flag' : this.tapMode);
    this.view.onKey = (tile, kind) => this.keyPress(tile, kind);
    this.view.onMiddle = (tile) => this.tell(describeTile(this.board, tile));
    this.view.onJump = (way) => this.jump(way);
    $('scene').addEventListener('focus', () => { if (this.canPlay()) this.tell(describeTile(this.board, this.view.middle())); });
    this.view.onRim = () => this.say('TURNED TO FACE YOU · NOW TAP YOUR TILE');
    this.feedback.setSound(store.read('sound') === 'on');
    this.feedback.setHaptics(store.read('haptics') !== 'off');
    this.feedback.tickOnTap($('scene')); // iPhone haptics need the real tap to pass through a hidden switch
    this.setupUI();
    const stage = $('stage');
    new ResizeObserver(() => this.view.resize(stage.clientWidth, stage.clientHeight)).observe(stage);
    this.darkDevice.addEventListener('change', () => this.applyTheme());

    // Pick up exactly where the player left off, then open on the title screen.
    this.loadModeProgress();
    this.openMenu();
    this.moveFocus = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => this.save());
    // Refresh an already-open daily menu across midnight without interrupting play.
    setInterval(() => {
      if (this.mode === 'daily' && !this.over && !$('menu').hidden && !$('menuMain').hidden && this.dailyDay !== this.dailyToOpen()) this.openMenu();
    }, 15000);
  }

  // ---------- theme ----------

  private dark() { return this.themePref === 'auto' ? this.darkDevice.matches : this.themePref === 'dark'; }

  private applyTheme() {
    const dark = this.dark(), root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.look = this.look.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#23201c' : '#f8f1e7');
    $('themeBtn').classList.toggle('is-dark', dark);
    Object.assign(this.view, { look: this.look, dark, contrast: this.contrast, ambient: this.showEffects });
    this.view.redraw();
    if (!$('menu').hidden && !$('menuHelp').hidden) drawHow($('menuHelp'), this.view); // light or dark changed while it was open
    this.updateSettings();
  }

  // ---------- level and mode ----------

  /** Progress lives under a prefix per run, so modes and practice tiers never touch each other. */
  private run() { return this.mode === 'practice' ? `practice.v1.${this.practiceTier}.` : `${this.mode}.v1.`; }
  private saveKey() { return this.mode === 'daily' ? `daily.v1.save.${this.dailyDay}` : `${this.run()}save`; }
  /** Bonus hearts are kept per run: Challenge and each Practice tier. Daily is the same for everyone; Zen has no hearts. */
  private mineOpenedOn(n: number) {
    const run = this.run();
    return (this.mineOn.get(run) ?? Number(store.read(`${run}mineOn`))) === n;
  }

  private rememberMine() {
    if (!this.rewardsKey()) return;
    this.mineOn.set(this.run(), this.level.number);
    store.write(`${this.run()}mineOn`, String(this.level.number));
  }

  private forgetMine() {
    this.mineOn.delete(this.run());
    store.remove(`${this.run()}mineOn`);
  }

  private rewardsKey() { return this.mode === 'challenge' || this.mode === 'practice' ? `${this.run()}rewards` : null; }
  private rewards(): RunRewards {
    const key = this.rewardsKey();
    return parseRewards(key ? store.get<unknown>(key) : null);
  }
  private setRewards(r: RunRewards) {
    const key = this.rewardsKey();
    if (key) store.set(key, r);
  }
  private reached(run: string) {
    const n = Number(store.read(`${run}level`));
    return Number.isSafeInteger(n) && n > 0 ? n : 1;
  }

  private refreshCompletions() {
    for (const date of completedDates(store.get<unknown>('daily.v1.completed'))) this.completed.add(date);
  }
  private dailyComplete() { return this.mode === 'daily' && this.completed.has(this.dailyDay); }

  /** Today, or yesterday while its sphere is still unfinished. */
  private dailyToOpen() {
    this.refreshCompletions();
    return dailyToOpen(dailyDate(), this.completed, (date) => {
      const s = store.get<Partial<Save>>(`daily.v1.save.${date}`);
      return !!s && ((s.history?.length ?? 0) > 0 || (s.undosLeft ?? BASE_UNDOS) < BASE_UNDOS);
    });
  }
  /** Older unfinished dailies can't be opened any more, so they needn't take up space. */
  private tidyDaily() {
    const prefix = KEY + 'daily.v1.save.';
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(prefix) && k.slice(-10) < this.dailyDay) localStorage.removeItem(k);
    } catch { /* private mode */ }
  }

  private loadModeProgress() {
    if (this.mode === 'daily') {
      this.dailyDay = this.dailyToOpen();
      this.tidyDaily();
      this.loadLevel(1, true);
    } else this.loadLevel(this.reached(this.run()), true);
  }

  private switchMode(mode: PlayMode) {
    if (this.over) return;
    if (this.mode !== mode) {
      this.save();
      this.mode = mode;
      store.write('mode', mode);
      this.loadModeProgress();
    }
    this.openMenu();
  }

  private setPracticeTier(tier: Difficulty) {
    if (this.mode !== 'practice' || this.over || tier === this.practiceTier) return;
    this.save();
    this.practiceTier = tier;
    store.write('practice.difficulty', tier);
    this.loadModeProgress();
    this.openMenu();
  }

  private loadLevel(n: number, restore = false) {
    this.hideGuide();
    clearTimeout(this.doneTimer);
    clearTimeout(this.hintCooldown);
    this.restHint(false);
    $<HTMLButtonElement>('hintBtn').disabled = false;
    this.level = this.mode === 'daily' ? generateDailyLevel(this.dailyDay) : this.mode === 'practice' ? generatePracticeLevel(n, this.practiceTier) : generateLevel(n);
    if (this.mode !== 'daily') store.write(`${this.run()}level`, String(n));
    if (!restore) store.remove(this.saveKey());

    const none = () => this.level.tiles.map(() => false);
    this.board = { level: this.level, open: none(), flag: none(), hit: none(), started: false, won: false };
    const bank = this.rewards();
    this.maxHearts = BASE_HEARTS + bank.bonusHearts;
    this.maxUndos = BASE_UNDOS + bank.bonusUndos;
    this.hearts = this.maxHearts;
    this.undosLeft = this.maxUndos;
    this.clean = !this.mineOpenedOn(n);
    this.hinted = false;
    this.over = false;
    this.history = [];
    this.found = [];
    this.applyTheme();
    this.view.setBoard(this.board);

    if (this.dailyComplete()) {
      this.board.open = this.level.mine.map((m) => !m);
      this.board.started = this.board.won = true;
    } else if (restore) this.restore();

    $('done').hidden = true;
    this.setTapMode('open');
    this.updateHUD();
  }

  // ---------- saving ----------

  private save(board = this.board, then: Partial<Save> = {}) {
    if (this.over || this.dailyComplete() || !this.board.started && !this.history.length && !this.hinted && this.undosLeft === this.maxUndos) return;
    store.set(this.saveKey(), {
      v: SAVE_VERSION, level: this.level.number, mines: this.level.mines,
      open: bits(board.open), flag: bits(board.flag), hit: bits(board.hit),
      hearts: this.hearts, undosLeft: this.undosLeft, maxHearts: this.maxHearts, maxUndos: this.maxUndos,
      clean: this.clean, hinted: this.hinted, history: this.history, turn: this.view.orientation, ...then,
    } satisfies Save);
  }

  private loadSave(): Save | null {
    const s = store.get<Save>(this.saveKey());
    if (!s || s.v !== SAVE_VERSION || s.level !== this.level.number || s.mines !== this.level.mines) return null;
    const { mine } = this.level, count = mine.length;
    const whole = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
    const row = (x: unknown) => typeof x === 'string' && x.length === count && /^[01]*$/.test(x);
    const ids = (x: unknown) => Array.isArray(x) && x.every((i) => whole(i, 0, count - 1));
    if (!row(s.open) || !row(s.flag) || !row(s.hit)) return null;
    // Open mines must be marked as hit, and nothing open may still carry a flag.
    if (mine.some((m, i) => (s.hit[i] === '1') !== (m && s.open[i] === '1') || (s.open[i] === '1' && s.flag[i] === '1'))) return null;
    if (!whole(s.maxHearts, BASE_HEARTS, BASE_HEARTS + MAX_BONUS_HEARTS) || !whole(s.maxUndos, BASE_UNDOS, BASE_UNDOS + MAX_BONUS_UNDOS) ||
        !whole(s.hearts, 1, s.maxHearts) || !whole(s.undosLeft, 0, s.maxUndos) || typeof s.clean !== 'boolean') return null;
    if (!Array.isArray(s.history) || !s.history.every((m) => m && ids(m.tiles) && ids(m.flags) && ids(m.hits) && whole(m.hearts, 1, s.maxHearts))) return null;
    return s;
  }

  /** Put back a saved level: tiles, flags, hearts, undos and the way the sphere was turned. */
  private restore() {
    const s = this.loadSave();
    if (!s) return;
    Object.assign(this.board, { open: unbits(s.open), flag: unbits(s.flag), hit: unbits(s.hit) });
    this.board.started = this.board.open.some(Boolean);
    this.maxHearts = s.maxHearts; this.maxUndos = s.maxUndos;
    this.hearts = s.hearts; this.undosLeft = s.undosLeft;
    this.clean = s.clean && this.clean;
    this.hinted = s.hinted === true;
    if (!this.clean) this.rememberMine();
    this.history = s.history;
    if (validTurn(s.turn)) this.view.orientation = s.turn;
  }

  // ---------- gameplay ----------

  private canPlay() {
    return !this.over && !this.dailyComplete() && ['menu', 'done', 'installSheet'].every((id) => Boolean($(id).hidden));
  }

  /** One tap or hold on a tile. */
  press(i: number, action: 'open' | 'flag') {
    if (!this.canPlay()) return;
    const { open, flag, hit, started } = this.board;
    const { tiles, num, start } = this.level;
    if (hit[i]) return;
    if (!started) {
      // The first tile is fixed, so a level (and the daily) is the same board for everyone.
      if (i === start) this.open([i]);
      else { this.view.face(start); this.say('START WITH THE GLOWING TILE', true); }
      return;
    }
    if (!open[i]) {
      if (action === 'flag') this.toggleFlag(i);
      else if (flag[i]) this.say('THAT ONE IS FLAGGED · HOLD IT TO UNFLAG', true);
      else this.open([i]);
      return;
    }
    // An open number: once its mines are all marked, open the rest around it.
    const n = num[i], near = tiles[i].near;
    const rest = near.filter((k) => !open[k] && !flag[k]);
    if (!n || !rest.length) return;
    const marked = near.filter((k) => flag[k] || hit[k]).length;
    if (marked === n) this.open(rest);
    else this.say(marked > n ? `THIS ${n} HAS TOO MANY FLAGS` : `FLAG ${n - marked} MORE AROUND THIS ${n} FIRST`, true);
  }

  // ---------- keyboard and screen readers ----------

  /** Read something out. The visible message line has its own announcements, so this only adds what it doesn't say. */
  private tell(text: string) {
    const say = $('say');
    // The same words twice in a row are only read again if the text changes, so add a space nobody hears.
    say.textContent = text && say.textContent === text ? `${text}\u00a0` : text;
  }

  /** Enter or F on the middle tile, then say what came of it. */
  private keyPress(i: number, kind: 'tap' | 'hold') {
    const { open, flag, started } = this.board, was = open.slice(), flagged = flag[i];
    this.press(i, kind === 'hold' ? 'flag' : 'open');
    if (this.over) { this.tell(''); return; } // the result card speaks for itself
    const opened = open.flatMap((o, k) => (o && !was[k] ? [k] : []));
    if (opened.length) {
      const what = describeOpening(this.board, i, opened);
      this.tell(this.board.hit[i] || what === 'A mine' ? (this.mode === 'zen' ? what : `${what}. ${plural(this.hearts, 'heart')} left`) : what);
    } else if (flag[i] !== flagged) this.tell(flag[i] ? 'Flagged' : 'Flag removed');
    else if (!started) this.tell(describeTile(this.board, this.level.start)); // sent to the first tile
    else this.tell(describeTile(this.board, i));
  }

  /** N and P: the next or previous covered tile beside a number. */
  private jump(way: 1 | -1) {
    if (!this.canPlay()) return;
    const ids = unfinished(this.board), at = this.view.middle();
    if (!ids.length) { this.tell('Every tile is open or flagged. One flag must be wrong'); return; }
    const to = way > 0 ? ids.find((i) => i > at) ?? ids[0] : ids.filter((i) => i < at).pop() ?? ids[ids.length - 1];
    this.view.face(to, false, true);
    this.tell(describeTile(this.board, to));
  }

  private open(ids: number[]) {
    const { board, level } = this;
    const move: Move = { tiles: [], flags: [], hits: [], hearts: this.hearts };
    const opened: [number, number][] = [];
    for (const i of ids) {
      if (board.open[i] || board.flag[i]) continue;
      if (level.mine[i]) {
        board.open[i] = board.hit[i] = true;
        move.hits.push(i);
        opened.push([i, 0]);
      } else opened.push(...flood(level.tiles, level.num, board.open, i));
    }
    if (!opened.length) return;
    for (const [i] of opened) {
      move.tiles.push(i);
      if (board.flag[i]) { board.flag[i] = false; move.flags.push(i); } // a wrong flag swept up by an opening patch
    }
    this.history.push(move);
    board.started = true;
    this.view.hint = null;
    this.view.opened(opened);

    if (move.hits.length) this.hitMine();
    else this.say(this.prompt());
    if (this.over) return;
    if (level.tiles.every((t) => board.open[t.id] || level.mine[t.id])) { this.win(); return; }
    if (!move.hits.length) this.feedback.play('open', this.reducedMotion.matches, Math.max(...opened.map(([, ring]) => ring)));
    this.advanceGuide('open');
    this.updateHUD();
    this.save();
  }

  private hitMine() {
    this.feedback.play('mine', this.reducedMotion.matches);
    this.clean = false;
    this.rememberMine();
    if (this.mode === 'zen') { this.say('A MINE · NO HARM DONE, CARRY ON', true); return; }
    this.hearts--;
    this.updateHUD();
    document.querySelectorAll('.heart')[this.hearts]?.classList.add('shake');
    this.say(this.hearts > 0 ? 'A MINE · THAT COST A HEART' : 'OUT OF HEARTS', true);
    if (this.hearts > 0) return;
    const giveUp = () => {
      store.remove(this.saveKey());
      if (this.rewardsKey()) this.setRewards(failLevel(this.rewards()));
    };
    const again = { label: 'TRY AGAIN', action: () => this.loadLevel(this.level.number) };
    const rescue = this.undosLeft > 0;
    if (rescue) {
      // Nothing is lost while an undo can still save the level. If the app is
      // closed on the card, the level reopens with that undo already spent.
      const move = this.history[this.history.length - 1], board = { ...this.board, open: [...this.board.open], flag: [...this.board.flag], hit: [...this.board.hit] };
      this.takeBack(board, move);
      this.save(board, { hearts: move.hearts, undosLeft: this.undosLeft - 1, history: this.history.slice(0, -1) });
    } else {
      giveUp();
      this.hideGuide();
    }
    this.over = true;
    this.updateHUD();
    this.doneTimer = window.setTimeout(() => {
      if (rescue) {
        this.showDone('OUT OF HEARTS', 'One mine too many', `You still have ${plural(this.undosLeft, 'undo')}. Take that move back, or start the sphere again.`, 'UNDO THAT MOVE', () => {
          this.undo();
          $<HTMLButtonElement>('hintBtn').disabled = false;
          $('scene').focus({ preventScroll: true });
        }, undefined, { label: again.label, action: () => { giveUp(); again.action(); } });
      } else this.showDone('OUT OF HEARTS', 'One mine too many', 'The sphere is the same next time. Take another look and try again.', again.label, again.action);
    }, 900);
  }

  private toggleFlag(i: number) {
    this.board.flag[i] = !this.board.flag[i];
    this.view.hint = null;
    this.view.redraw();
    this.feedback.play('flag', this.reducedMotion.matches);
    this.say(this.prompt());
    if (this.board.flag[i]) this.advanceGuide('flag');
    this.updateHUD();
    this.save();
  }

  private win() {
    this.over = true;
    this.board.won = true;
    this.hideGuide();
    if (this.guideStep) this.finishGuide();
    store.remove(this.saveKey());
    // Settled now, so closing the app during the bloom still lands on the next level.
    const result = this.rewardsKey() ? finishLevel(this.rewards(), this.hearts, this.clean && !this.hinted) : null;
    this.forgetMine();
    const tier = celebrationTier(!!result?.perfect, result?.next.streak ?? 0);
    this.feedback.play(tier === 'calm' ? 'complete' : tier, this.reducedMotion.matches);
    this.board.flag.fill(false);
    this.view.celebrate(tier);
    this.say('ALL CLEAR');
    const delay = this.reducedMotion.matches ? 500 : 2600; // let the sphere bloom first
    const { mines, number, difficulty } = this.level;
    if (this.mode === 'daily') {
      this.refreshCompletions();
      this.completed.add(this.dailyDay);
      store.set('daily.v1.completed', [...this.completed].sort());
      cozyLevelDone(0, 'daily');
      const stats = dailyStats([...this.completed]), day = this.dailyDay;
      this.doneTimer = window.setTimeout(() => this.showDone('DAILY · COMPLETE', 'A moment of calm',
        `${dayName(day)} · ${stats.current} day streak. The next sphere arrives at ${nextDailyTime()}.`, 'BACK TO MENU',
        () => { this.loadModeProgress(); this.openMenu(); }, { tier }), delay);
    } else {
      store.write(`${this.run()}level`, String(number + 1));
      cozyLevelDone(number, this.mode, this.practiceTier);
      let eyebrow = this.mode === 'zen' ? 'ZEN · COMPLETE' : `${difficulty.toUpperCase()} · COMPLETE`;
      let text = `All ${mines} mines are in bloom.`;
      if (result) {
        this.setRewards(result.next);
        text += ' ' + rewardMessage(result, this.hinted && this.clean);
        if (result.perfect) eyebrow = `PERFECT · ${eyebrow}`;
      }
      this.doneTimer = window.setTimeout(() => this.showDone(eyebrow, `Level ${number}`, text, 'NEXT LEVEL',
        () => { this.loadLevel(number + 1); if ($('menu').hidden) this.cozyGate(); }, { tier, result }), delay);
    }
    this.updateHUD();
  }

  /** Take back the last opening. A mine goes back under cover with a flag on it, and its heart returns. */
  private undo() {
    if (!this.canPlay() || (this.mode !== 'zen' && this.undosLeft <= 0)) return;
    const move = this.history.pop();
    if (!move) return;
    const { board } = this;
    this.takeBack(board, move);
    this.hearts = move.hearts;
    if (this.mode !== 'zen') this.undosLeft--;
    this.view.hint = null;
    if (!board.started) this.view.face(this.level.start);
    this.view.redraw();
    this.feedback.play('undo', this.reducedMotion.matches);
    this.say(move.hits.length ? 'TAKEN BACK · THE MINE IS FLAGGED' : this.prompt());
    this.updateHUD();
    this.save();
  }

  private takeBack(board: Board, move: Move) {
    for (const i of move.tiles) { board.open[i] = board.hit[i] = false; board.flag[i] = false; }
    for (const i of [...move.flags, ...move.hits]) board.flag[i] = true;
    board.started = board.open.some(Boolean);
  }

  // ---------- hints ----------

  /** While the hint button rests it says so. `disabled` would drop the keyboard focus. */
  private restHint(on: boolean) {
    $('hintBtn').classList.toggle('cooling', on);
    $('hintBtn').setAttribute('aria-disabled', String(on));
  }

  private hint() {
    const btn = $<HTMLButtonElement>('hintBtn');
    if (!this.canPlay() || btn.disabled || btn.classList.contains('cooling') || !this.showStep()) return;
    this.feedback.play('hint', this.reducedMotion.matches);
    this.hinted = true;
    this.save();
    this.restHint(true);
    this.hintCooldown = window.setTimeout(() => this.restHint(false), HINT_REST_MS);
  }

  /** Light up the next thing logic can settle, and the numbers that prove it. */
  private showStep(want?: 'mine'): boolean {
    const { open, flag, hit, started } = this.board;
    const { tiles, num, mine, mines, start } = this.level;
    const light = (on: number[], why: number[], text: string) => {
      this.view.hint = { on, why };
      this.view.face(why[0] ?? on[0]);
      this.say(text);
      return true;
    };
    if (!started) return light([start], [], 'START WITH THE GLOWING TILE');
    const wrong = tiles.find((t) => flag[t.id] && !mine[t.id]);
    if (wrong && !want) return light([wrong.id], [], 'THIS FLAG IS ON A SAFE TILE · HOLD IT TO UNFLAG');
    const known = hit.slice();
    for (let d = deduce(tiles, num, open, known, mines); d; d = deduce(tiles, num, open, known, mines)) {
      const toFlag = d.mines.filter((i) => !flag[i]);
      if (toFlag.length || (d.safe.length && !want)) {
        const on = d.safe.length && !want ? d.safe : toFlag, many = on.length > 1;
        const from = d.why.length > 1 ? 'COMPARE THE OUTLINED NUMBERS' : d.why.length ? 'READ THE OUTLINED NUMBER' : 'COUNT THE MINES LEFT';
        const are = many ? 'GLOWING TILES ARE' : 'THE GLOWING TILE IS';
        return light(on, d.why, `${from} · ${are} ${on === toFlag ? (many ? 'MINES' : 'A MINE') : 'SAFE'}`);
      }
      if (!d.mines.length) return false;
      for (const i of d.mines) known[i] = true;
    }
    return false;
  }

  /** The compass: turn to a covered tile beside an open number, a different spot each time. */
  private find() {
    if (!this.canPlay()) return;
    const { open, flag, hit, started } = this.board, { tiles } = this.level;
    if (!started) { this.view.face(this.level.start); return; }
    const left = tiles.filter((t) => !open[t.id] && !flag[t.id]);
    if (!left.length) { this.say('EVERY TILE IS FLAGGED · ONE FLAG MUST BE WRONG', true); return; }
    const edge = left.filter((t) => t.near.some((k) => open[k] && !hit[k]));
    const pool = edge.length ? edge : left;
    const away = pool.filter((t) => this.view.facing(t.id) < 0.8);
    let spots = away.filter((t) => this.found.every((v) => dot(v, t.n) < 0.75));
    if (!spots.length) { this.found = []; spots = away; }
    const to = (spots.length ? spots : pool).reduce((a, b) => (this.view.facing(b.id) > this.view.facing(a.id) ? b : a));
    this.found.push(to.n);
    this.view.face(to.id);
    this.say(spots.length ? 'STILL COVERED HERE' : 'THE LAST COVERED TILES ARE RIGHT HERE', true);
  }

  // ---------- guided play ----------

  private startGuide() {
    if (!this.canPlay()) return;
    this.setGuide(this.board.started ? 2 : 1);
  }

  private setGuide(step: number) {
    this.guideStep = step;
    const [title, text] = [
      ['1 · Open the glowing tile', 'It is always safe, and it opens a patch of tiles around it. Drag anywhere to turn the sphere.'],
      ['2 · Find a mine', 'A number counts the mines in the tiles touching it. Here the outlined number proves that what glows is a mine. Hold a glowing tile to plant a flag.'],
      ['3 · Open what is safe', 'When a number has all its mines flagged, everything else around it is safe. Tap the number to open the rest. Use the light bulb if you get stuck.'],
    ][step - 1];
    $('guideTitle').textContent = title;
    $('guideText').textContent = text;
    $('guide').hidden = false;
    if (step === 1) this.view.face(this.level.start);
    if (step === 2 && !this.showStep('mine')) this.setGuide(3);
  }

  private advanceGuide(did: 'open' | 'flag') {
    if (this.guideStep === 1 && did === 'open') this.setGuide(2);
    else if (this.guideStep === 2 && did === 'flag') this.setGuide(3);
    else if (this.guideStep === 3 && did === 'open') this.finishGuide();
  }

  private hideGuide() { $('guide').hidden = true; if (!this.over) this.guideStep = 0; }

  private finishGuide() {
    $('guide').hidden = true;
    this.guideStep = 0;
    this.guideSeen = true;
    store.write('guideSeen', 'yes');
  }

  // ---------- menu ----------

  private paneOpener: HTMLElement | null = null;
  /** False until the title screen first shows, so launch doesn't draw a focus ring on Play. */
  private moveFocus = false;

  private showPane(id: string) {
    // Remember which main-menu button opened a sub-pane, to return focus there on Back.
    const active = document.activeElement as HTMLElement | null;
    if (id !== 'menuMain' && active && $('menuMain').contains(active)) this.paneOpener = active;
    for (const p of ['menuMain', 'menuSettings', 'menuGames', 'menuConfirm', 'menuHelp', 'menuStats']) $(p).hidden = p !== id;
    const pane = $(id);
    pane.scrollTop = 0;
    const back = id === 'menuMain' && this.paneOpener && !this.paneOpener.hidden ? this.paneOpener : null;
    if (id === 'menuMain') this.paneOpener = null;
    const target = back ?? pane.querySelector<HTMLElement>('[tabindex="-1"]') ??
      pane.querySelector<HTMLElement>('.menu-btn.primary:not([disabled])') ??
      pane.querySelector<HTMLElement>('button:not([disabled]):not([hidden]), a[href], select');
    if (this.moveFocus) target?.focus({ preventScroll: true });
  }

  /** The title screen at launch and the pause screen during play. */
  private openMenu() {
    if (this.over) return;
    if (this.mode === 'daily') {
      this.save();
      // A new day's sphere, unless yesterday's is still being played.
      if (this.dailyToOpen() !== this.dailyDay) this.loadModeProgress();
    }
    const { mode } = this, daily = mode === 'daily', practice = mode === 'practice', complete = this.dailyComplete();
    const started = this.board.started || this.hinted || this.undosLeft < this.maxUndos;
    $('mContinueLabel').textContent = complete ? 'Completed' : started ? 'Continue' : 'Play';
    const label = sentence(this.levelLabel());
    $('mContinueSub').textContent = complete ? `Next sphere at ${nextDailyTime()}` : started ? `${label} · ${this.percent()}%` : label;
    $('mRestart').hidden = !started || complete;
    const late = this.mode === 'daily' && !complete && this.dailyDay !== dailyDate();
    $('mRestart').classList.toggle('quiet', !late); // the way to today's stands out
    $('mRestart').textContent = late ? "Go to today's sphere" : this.mode === 'daily' ? 'Restart sphere' : 'Restart level';
    $('mNew').hidden = daily;
    $('practicePicker').hidden = !practice;
    $<HTMLSelectElement>('practiceTier').value = this.practiceTier;
    $<HTMLButtonElement>('mContinue').disabled = complete;
    $<HTMLButtonElement>('guideStart').disabled = complete;
    for (const b of buttons('modePicker')) this.mark(b, b.dataset.mode === mode);
    $('modeDescription').textContent = {
      challenge: 'Three hearts and three undos per level. Play it perfectly to earn a bonus heart.',
      zen: 'No hearts to lose. No limits on undo.',
      daily: late ? `${dayName(this.dailyDay)} · Yesterday's sphere is still open. It counts for its own day.` : `${dayName(this.dailyDay)} · One shared sphere a day. The next one arrives at ${nextDailyTime()}.`,
      practice: 'Choose a difficulty. Each tier saves separately and banks its own bonus hearts.',
    }[mode];
    $('menu').hidden = false;
    this.showPane('menuMain');
  }

  /** Inside the Cozy Hill app, a level past the free ones opens the app's paywall as play is about to start. */
  private cozyGate() { return cozyGate(this.level.number, this.mode, this.practiceTier); }

  private closeMenu() {
    if (this.dailyComplete()) { this.showPane('menuMain'); return; }
    if (!this.cozyGate()) return;
    const hadFocus = $('menu').contains(document.activeElement);
    $('menu').hidden = true;
    if (hadFocus) $('scene').focus({ preventScroll: true });
  }

  private confirmAction: (() => void) | null = null;
  private askConfirm(title: string, text: string, yes: string, action: () => void) {
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmYes').textContent = sentence(yes);
    this.confirmAction = action;
    this.showPane('menuConfirm');
  }

  /** `close` puts the menu away. Yesterday's daily can't be restarted, only left for today's. */
  private askRestart(close: () => void) {
    if (this.mode === 'daily' && this.dailyDay !== dailyDate()) {
      this.askConfirm("Go to today's sphere?", "Yesterday's sphere will be put away unfinished.", "TODAY'S SPHERE", () => {
        store.remove(this.saveKey());
        this.loadModeProgress();
        this.openMenu(); // keeps the menu right if today's is already solved
        close();
      });
      return;
    }
    this.askConfirm(this.mode === 'daily' ? "Restart today's sphere?" : `Restart level ${this.level.number}?`,
      'Your progress on it will be cleared.' + (this.rewardsKey() && !this.clean ? " A mine was opened here, so this level can't be perfect." : ''), 'RESTART', () => { close(); this.loadLevel(this.level.number); });
  }

  private askNewGame(close: () => void) {
    const tier = this.practiceTier[0].toUpperCase() + this.practiceTier.slice(1);
    const run = this.mode === 'practice' ? `${tier} Practice` : this.mode === 'zen' ? 'Zen' : 'Challenge';
    this.askConfirm(`Start ${run} over from level 1?`, `Only your ${run} progress will be reset.`, 'START OVER', () => { close(); this.loadLevel(1); });
  }

  private showStats() {
    this.refreshCompletions();
    const stats = dailyStats([...this.completed]);
    $('statTotal').textContent = String(stats.total);
    $('statCurrent').textContent = String(stats.current);
    $('statLongest').textContent = String(stats.longest);
    // For the active campaign, use live progress in case storage is unavailable.
    const cleared = (mode: PlayMode) => String((this.mode === mode ? this.level.number : this.reached(`${mode}.v1.`)) - 1);
    $('statChallenge').textContent = cleared('challenge');
    $('statZen').textContent = cleared('zen');
    const tiers = DIFFICULTIES.map((d) => `practice.v1.${d}.`);
    $('statPractice').textContent = String(tiers.reduce((sum, run) => sum + this.reached(run) - 1, 0));
    $('statPerfect').textContent = String(Math.max(...['challenge.v1.', ...tiers].map((run) => parseRewards(store.get<unknown>(`${run}rewards`)).bestStreak)));
    $('dailyCalendar').replaceChildren(...stats.calendar.map((day) => {
      const cell = document.createElement('span');
      cell.className = 'calendar-day' + (day.complete ? ' complete' : '') + (day.today ? ' today' : '');
      cell.textContent = day.date.slice(8);
      cell.title = `${dayName(day.date)} · ${day.complete ? 'Completed' : 'Not completed'}`;
      cell.setAttribute('aria-label', cell.title + (day.today ? ' · Today' : ''));
      cell.setAttribute('role', 'listitem');
      return cell;
    }));
    this.showPane('menuStats');
  }

  // ---------- controls and settings ----------

  private setupUI() {
    const on = (id: string, fn: () => void) => $(id).addEventListener('click', fn);
    on('menuBtn', () => this.openMenu());
    on('mContinue', () => {
      if (this.mode === 'daily' && this.dailyDay !== this.dailyToOpen()) this.openMenu();
      if (this.dailyComplete()) return;
      this.closeMenu();
      if ((this.mode === 'challenge' || this.mode === 'zen') && !this.guideSeen && !this.guideStep && this.level.number === 1 && !this.board.started) this.startGuide();
    });
    for (const b of buttons('modePicker')) b.addEventListener('click', () => this.switchMode(b.dataset.mode as PlayMode));
    $('practiceTier').addEventListener('change', (e) => {
      const tier = DIFFICULTIES.find((d) => d === (e.target as HTMLSelectElement).value);
      if (tier) this.setPracticeTier(tier);
    });
    on('mStats', () => this.showStats());
    on('mHelp', () => { this.showPane('menuHelp'); drawHow($('menuHelp'), this.view); });
    on('mSettings', () => this.showPane('menuSettings'));
    on('mGames', () => this.showPane('menuGames'));
    on('mNew', () => this.askNewGame(() => this.closeMenu()));
    on('mRestart', () => this.askRestart(() => this.closeMenu()));
    on('confirmYes', () => { const yes = this.confirmAction; this.confirmAction = null; yes?.(); });
    on('guideStart', () => { this.closeMenu(); this.startGuide(); });
    on('guideSkip', () => this.finishGuide());
    on('hintBtn', () => this.hint());
    on('undoBtn', () => this.undo());
    on('findBtn', () => this.find());
    on('resetView', () => {
      if (!this.canPlay()) return;
      this.view.resetView();
      this.say('VIEW RESET · DRAG TO TURN', true);
      this.save();
    });
    $('menu').querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => this.showPane('menuMain')));
    addEventListener('keydown', (e) => {
      if (!$('done').hidden || !$('installSheet').hidden) return;
      if (e.key === 'Escape') {
        if ($('menu').hidden) this.openMenu();
        else if ($('menuMain').hidden) this.showPane('menuMain');
        else this.closeMenu();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); }
      else if (e.key.toLowerCase() === 'h' && !e.metaKey && !e.ctrlKey && $('menu').hidden) this.hint();
    });

    const choose = (id: string, fn: (v: string) => void) => {
      for (const b of buttons(id)) b.addEventListener('click', () => { fn(b.dataset.v!); this.updateSettings(); });
    };
    choose('segTap', (v) => { if (this.canPlay()) { this.setTapMode(v as 'open' | 'flag'); } });
    choose('segTheme', (v) => { this.themePref = v as ThemePref; store.write('theme', v); this.applyTheme(); });
    on('soundBtn', () => this.setSound(!this.feedback.sound));
    on('themeBtn', () => { this.themePref = this.dark() ? 'light' : 'dark'; store.write('theme', this.themePref); this.applyTheme(); });
    choose('segText', (v) => {
      store.write('text', v);
      if (v === 'large') document.documentElement.dataset.text = 'large';
      else delete document.documentElement.dataset.text;
    });
    choose('segNumbers', (v) => { this.contrast = v === 'contrast'; store.write('numbers', v); this.applyTheme(); });
    choose('segSound', (v) => this.setSound(v === 'on'));
    choose('segHaptics', (v) => { this.feedback.setHaptics(v === 'on'); store.write('haptics', v); if (v === 'on' && !this.reducedMotion.matches) this.feedback.buzz('open'); });
    choose('segEffects', (v) => { this.showEffects = v === 'on'; store.write('effects', v); this.applyTheme(); });
    for (const el of [$('hintBtn'), $('undoBtn'), buttons('segHaptics').find((b) => b.dataset.v === 'on')]) if (el) this.feedback.tickOnTap(el);
    $('hapticsNote').textContent = !this.feedback.hapticsSupported ? 'Haptics are not available on this device or browser.'
      : this.feedback.hapticsAreTicks ? 'On iPhone, haptics are one light tap as you play (iOS 18 or later). Off when Reduce Motion is active.'
      : 'Vibration is disabled when Reduce Motion is active.';

    $('lookList').replaceChildren(...LOOKS.map((look) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'look-choice';
      b.dataset.id = look.id;
      b.setAttribute('role', 'radio');
      b.innerHTML = `<span class="look-preview look-${look.id}" aria-hidden="true"></span><span class="look-label"><strong>${look.name}</strong><small>${look.description}</small></span>`;
      b.addEventListener('click', () => { this.look = look; store.write('look', look.id); this.applyTheme(); });
      return b;
    }));
    document.fonts?.ready.then(() => this.updateSettings());
  }

  private mark(b: HTMLElement, on: boolean) {
    b.classList.toggle('on', on);
    b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed', String(on));
  }

  private setTapMode(v: 'open' | 'flag') {
    this.tapMode = v;
    for (const b of buttons('segTap')) this.mark(b, b.dataset.v === v);
    this.say(this.prompt());
  }

  private setSound(on: boolean) {
    this.feedback.setSound(on);
    store.write('sound', on ? 'on' : 'off');
    if (on) this.feedback.play('hint', true);
    this.updateSettings();
  }

  /** Reflect every choice in the Settings pane, and the sound button. */
  private updateSettings() {
    $('soundBtn').classList.toggle('muted', !this.feedback.sound);
    $('soundBtn').setAttribute('aria-label', this.feedback.sound ? 'Turn sound off' : 'Turn sound on');
    const state: Record<string, string> = {
      segTheme: this.themePref,
      segText: document.documentElement.dataset.text === 'large' ? 'large' : 'standard',
      segNumbers: this.contrast ? 'contrast' : 'theme',
      segSound: this.feedback.sound ? 'on' : 'off',
      segHaptics: this.feedback.haptics ? 'on' : 'off',
      segEffects: this.showEffects ? 'on' : 'off',
    };
    for (const [id, value] of Object.entries(state)) for (const b of buttons(id)) this.mark(b, b.dataset.v === value);
    for (const b of buttons('segHaptics')) b.disabled = !this.feedback.hapticsSupported;
    for (const b of buttons('lookList')) this.mark(b, b.dataset.id === this.look.id);
  }

  // ---------- header, messages and the result card ----------

  private percent() {
    const { mine, mines, tiles } = this.level;
    return Math.floor((100 * this.board.open.filter((o, i) => o && !mine[i]).length) / (tiles.length - mines));
  }

  private updateHUD() {
    const { flag, hit, won } = this.board;
    const left = this.level.mines - flag.filter(Boolean).length - hit.filter(Boolean).length;
    $('sub').textContent = sentence(won ? `${this.levelLabel()} · CLEAR` : this.levelLabel());
    const pct = this.percent(), zen = this.mode === 'zen', bonus = this.maxHearts - BASE_HEARTS;
    $('barFill').style.width = `${pct}%`;
    $('mineCount').textContent = String(won ? 0 : left);
    $('minesLeft').setAttribute('aria-label', `${plural(won ? 0 : left, 'mine')} left to flag`);
    $('barFill').parentElement?.setAttribute('aria-valuenow', String(pct));
    $('hearts').setAttribute('aria-label', zen ? 'Zen mode: unlimited mistakes'
      : `${this.hearts} of ${this.maxHearts} hearts left${bonus > 0 ? `, including ${bonus} bonus` : ''}`);
    $('hearts').innerHTML = zen ? '<span class="zen-mark" aria-hidden="true">∞</span>' : HEART_SVG.repeat(this.maxHearts);
    // Bonus hearts sit at the end and are spent first.
    document.querySelectorAll('.heart').forEach((h, i) => {
      h.classList.toggle('lost', i >= this.hearts);
      h.classList.toggle('bonus', i >= BASE_HEARTS);
    });
    const done = this.over || this.dailyComplete();
    if (done) $<HTMLButtonElement>('hintBtn').disabled = true;
    $('undoCount').textContent = zen ? '∞' : String(this.undosLeft);
    $('undoBtn').setAttribute('aria-label', zen ? 'Undo the last opening (unlimited)' : `Undo the last opening (${this.undosLeft} left)`);
    $<HTMLButtonElement>('undoBtn').disabled = (!zen && this.undosLeft <= 0) || !this.history.length || done;
  }

  /** e.g. "LEVEL 7 · HARD" */
  private levelLabel() {
    const { number, difficulty } = this.level;
    if (this.mode === 'daily') return `DAILY · ${dayName(this.dailyDay, true).toUpperCase()}`;
    if (this.mode === 'practice') return `PRACTICE ${number} · ${difficulty.toUpperCase()}`;
    return `${this.mode === 'zen' ? 'ZEN' : 'LEVEL'} ${number} · ${difficulty.toUpperCase()}`;
  }

  private prompt() {
    if (!this.board.started) return 'TAP THE GLOWING TILE TO BEGIN';
    return this.tapMode === 'flag' ? 'TAP TO FLAG · DRAG TO TURN' : 'TAP TO OPEN · HOLD TO FLAG · DRAG TO TURN';
  }

  private say(text: string, flash = false) {
    const h = $('hint');
    h.textContent = sentence(text);
    h.classList.toggle('flash', flash);
    clearTimeout(this.messageTimer);
    if (flash && !this.over) this.messageTimer = window.setTimeout(() => this.say(this.prompt()), 2800);
  }

  private showDone(eyebrow: string, title: string, text: string, btn: string, action: () => void, win?: { tier: Tier; result?: LevelResult | null }, alt?: { label: string; action: () => void }) {
    $('doneEyebrow').textContent = sentence(eyebrow);
    $('doneTitle').textContent = title;
    $('doneText').textContent = text;
    $('done').classList.toggle('win', !!win);
    const card = $('doneCard');
    if (win) card.dataset.tier = win.tier;
    else delete card.dataset.tier;
    this.renderBadges(win?.result ?? null);
    const b = $<HTMLButtonElement>('doneBtn');
    b.textContent = sentence(btn);
    const close = (then: () => void) => { $('done').hidden = true; this.over = false; then(); };
    b.onclick = () => close(action);
    const other = $<HTMLButtonElement>('doneAlt');
    other.hidden = !alt;
    other.textContent = sentence(alt?.label ?? '');
    other.onclick = () => { if (alt) close(alt.action); };
    $('done').hidden = false;
    b.focus({ preventScroll: true });
  }

  /** What was earned, and progress to the streak undo. The text says the same for screen readers. */
  private renderBadges(result: LevelResult | null) {
    const row = $('doneBadges');
    row.replaceChildren();
    row.hidden = !result?.perfect;
    if (!result?.perfect) return;
    const { streak } = result.next;
    const filled = result.earnedUndo ? STREAK_FOR_UNDO : streak % STREAK_FOR_UNDO;
    row.innerHTML = (result.earnedHeart ? '<span class="done-chip chip-heart">+1 ♥</span>' : '') + (result.earnedUndo ? '<span class="done-chip chip-undo">+1 undo</span>' : '') +
      `<span class="done-pips">${Array.from({ length: STREAK_FOR_UNDO }, (_, i) => `<i class="${i < filled ? 'on' : ''}" style="--i:${i}"></i>`).join('')}<b>${streak > 1 ? `${streak} in a row` : 'Streak'}</b></span>`;
  }
}

const game = new Game();
setupPwa();
setupAnalytics();
// Handy for poking at the game from the browser console during development.
if (import.meta.env.DEV) Object.assign(window, { game });

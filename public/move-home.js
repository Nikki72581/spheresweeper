/* Moves Spheresweeper players from the old address to the new one, progress included.
 *
 * Browsers keep saves separate for each web address, so a plain redirect would
 * leave everyone back at level 1. Instead, this runs before the game starts:
 *
 * - On the OLD address it checks that the new one can be reached, then goes
 *   there with the player's saves in the part of the link after "#". That part
 *   stays in the browser and is never sent to a server. If the new address
 *   can't be reached (no connection), the game simply opens here as before.
 * - On the NEW address it merges those saves in, tidies the link and shows a
 *   short note. Merging never replaces further progress with less.
 *
 * The old saves are left where they are, as a backup. Copies installed on a
 * home screen from the old address are left alone: an installed iPhone app
 * keeps its own storage, so moving it could lose progress.
 *
 * Same approach as Untangle's public/move-home.js, with Spheresweeper's own saves.
 * If you change this file, raise the ?v= number in index.html and public/sw.js.
 */
(function (root) {
  'use strict';

  var OLD_HOSTS = ['spheresweeper.vercel.app'];
  var NEW_HOME = 'https://spheresweeper.cozyhillgames.com';
  var TAG = '#move=';
  var REACH_MS = 2500;   // how long to wait for the new address to answer

  var LAST = 'spheresweeper.move.last'; // the progress already brought over, so it's only merged once
  var KEY = /^spheresweeper\.[A-Za-z0-9._-]+$/;
  var DAILY_DONE = 'spheresweeper.daily.v1.completed';
  var DATE = /^\d{4}-\d{2}-\d{2}$/;

  // ---------- Packing the saves into a link ----------
  function collect(storage) {
    var data = {};
    for (var i = 0; i < storage.length; i++) {
      var k = storage.key(i);
      if (KEY.test(k) && k.indexOf('spheresweeper.move.') !== 0) data[k] = storage.getItem(k);
    }
    return data;
  }
  function pack(data) {
    var bytes = new TextEncoder().encode(JSON.stringify({ v: 1, data: data }));
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unpack(text) {
    try {
      var s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
      var bytes = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      var parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (!parsed || parsed.v !== 1 || !parsed.data || typeof parsed.data !== 'object') return null;
      var data = {};
      Object.keys(parsed.data).forEach(function (k) {
        if (KEY.test(k) && k.indexOf('spheresweeper.move.') !== 0 && typeof parsed.data[k] === 'string') data[k] = parsed.data[k];
      });
      return data;
    } catch (e) { return null; }
  }

  // ---------- Merging ----------
  function read(v) {
    try { return JSON.parse(v); } catch (e) { return null; }
  }
  function object(v) {
    v = read(v);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }
  function whole(v) {
    return Number.isSafeInteger(v) && v > 0 ? v : 0;
  }
  function levelOf(v) { return whole(read(v)); }
  function dates(v) {
    var list = read(v);
    return Array.isArray(list) ? list.filter(function (d) { return typeof d === 'string' && DATE.test(d); }) : [];
  }
  function union(a, b) {
    return a.concat(b).filter(function (x, i, all) { return all.indexOf(x) === i; });
  }
  /** The start of a run's keys ('spheresweeper.challenge.v1.', 'spheresweeper.practice.v1.hard.'), or null if this isn't a level key. */
  function runOf(k) {
    var m = /^(spheresweeper\.(?:challenge\.v1\.|zen\.v1\.|practice\.v1\.[a-z]+\.))level$/.exec(k);
    return m ? m[1] : null;
  }
  /** What makes one trip different from another: levels reached and dailies finished. */
  function fingerprint(data) {
    return Object.keys(data).filter(function (k) {
      return ((runOf(k) !== null) && levelOf(data[k]) > 1) || k === DAILY_DONE;
    }).sort().map(function (k) { return k + '=' + data[k]; }).join(';');
  }
  /** True when there's something worth mentioning: past level 1, a level under way, or a finished daily. */
  function hasProgress(data) {
    return Object.keys(data).some(function (k) {
      if (runOf(k) !== null) return levelOf(data[k]) > 1;
      if (k === DAILY_DONE) return dates(data[k]).length > 0;
      var save = /\.save(\.|$)/.test(k) && object(data[k]);
      return !!save && Array.isArray(save.history) && save.history.length > 0;
    });
  }
  /** The longest run of perfect levels is a record, so it's kept whichever side's extras are used. */
  function perfectRun(v) {
    v = object(v);
    return Math.max(whole(v.bestStreak), whole(v.streak));
  }
  function merge(storage, data) {
    var handled = {};
    function take(k) {
      if (data[k] !== undefined) storage.setItem(k, data[k]);
      else storage.removeItem(k);
    }
    Object.keys(data).forEach(function (k) {
      var run = runOf(k);
      if (run === null) return;
      var save = run + 'save', rewards = run + 'rewards', parts = [save, rewards, run + 'mineOn'];
      handled[k] = true;
      parts.forEach(function (p) { handled[p] = true; });
      var theirs = levelOf(data[k]), here = levelOf(storage.getItem(k));
      if (!theirs) return;
      var record = Math.max(perfectRun(data[rewards]), perfectRun(storage.getItem(rewards)));
      if (theirs > here) {          // further there: its level, its save and its extras
        storage.setItem(k, String(theirs));
        parts.forEach(take);
      } else if (theirs === here && storage.getItem(save) === null && data[save] !== undefined) {
        parts.forEach(function (p) { if (data[p] !== undefined) take(p); }); // the same level, but only started there
      }
      if (record > perfectRun(storage.getItem(rewards))) {
        var bank = object(storage.getItem(rewards));
        bank.bestStreak = record;
        storage.setItem(rewards, JSON.stringify(bank));
      }
    });
    if (data[DAILY_DONE] !== undefined) {
      handled[DAILY_DONE] = true;
      var days = union(dates(storage.getItem(DAILY_DONE)), dates(data[DAILY_DONE])).sort();
      if (days.length) storage.setItem(DAILY_DONE, JSON.stringify(days));
    }
    // Settings and unfinished dailies: keep what's here, fill in what's missing.
    Object.keys(data).forEach(function (k) {
      if (!handled[k] && storage.getItem(k) === null) storage.setItem(k, data[k]);
    });
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { collect: collect, pack: pack, unpack: unpack, merge: merge, fingerprint: fingerprint, hasProgress: hasProgress };
    return;
  }
  if (root.COZY_GAME) return; // inside the Cozy Hill app there's nothing to move

  // ---------- Old address: take the player to the new one ----------
  function leave() {
    var installed = navigator.standalone === true || (root.matchMedia && matchMedia('(display-mode: standalone)').matches);
    if (installed) return;
    var html = document.documentElement;
    var show = function () { html.style.visibility = ''; root.SPHERESWEEPER_MOVING = false; };
    root.SPHERESWEEPER_MOVING = true;    // analytics waits, so a visit isn't counted at both addresses
    html.style.visibility = 'hidden'; // no flash of the game before it moves
    var gone = false;
    var timer = setTimeout(function () { gone = true; show(); }, REACH_MS);
    fetch(NEW_HOME + '/favicon.svg', { mode: 'no-cors', cache: 'no-store' }).then(function () {
      if (gone) return;
      clearTimeout(timer);
      var saves = '';
      try { saves = TAG + pack(collect(localStorage)); } catch (e) { saves = TAG + pack({}); }
      location.replace(NEW_HOME + '/' + location.search + saves);
      setTimeout(show, 4000); // in case the browser refuses to go
    }).catch(function () { clearTimeout(timer); show(); });
  }

  // ---------- New address: bring the saves in ----------
  function arrive() {
    var data = unpack(location.hash.slice(TAG.length));
    history.replaceState(null, '', location.pathname + location.search);
    if (!data) return;
    var first = true;
    try {
      var print = fingerprint(data);
      var last = localStorage.getItem(LAST);
      first = last === null;
      if (last !== print) {
        merge(localStorage, data);
        localStorage.setItem(LAST, print);
      }
    } catch (e) { return; /* storage blocked or full: nothing to bring in */ }
    if (first) document.addEventListener('DOMContentLoaded', function () { welcome(hasProgress(data)); });
  }
  function welcome(withProgress) {
    var note = document.createElement('div');
    note.className = 'moved-note';
    note.setAttribute('role', 'status');
    var text = document.createElement('p');
    var title = document.createElement('b');
    title.textContent = 'Spheresweeper has a new home';
    text.append(title, (withProgress ? 'Your progress came with you. ' : '') + 'If you bookmarked the game, save this page instead.');
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'GOT IT';
    ok.addEventListener('click', function () { note.remove(); });
    note.append(text, ok);
    document.body.append(note);
  }

  if (OLD_HOSTS.indexOf(location.hostname) >= 0) leave();
  else if (location.hash.indexOf(TAG) === 0) arrive();
})(typeof window === 'undefined' ? globalThis : window);

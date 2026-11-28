/* LifeQuest V114 · startup order (runs in <head>, appended to early.js by v114/build.cjs).
 * Order: title screen → login → character (name + appearance) → intro ("The City That Grew" origin film, then the
 * arrival-train story) → placement test → tutorial → play.
 * The V113 modules start these screens from independent timers, so the order used to be a race: the placement test
 * could open on top of the login, and when the train story won the race it paused the scene and the origin film was
 * lost for good. Nothing in V113 is edited: public functions are wrapped before the game loader runs (this
 * DOMContentLoaded listener is registered first, so it runs first).
 *  - device picker: not part of the order; the device the picker recommends is pre-selected (Menu → Settings to
 *    change; ?device=ask still shows it).
 *  - LQDevice.ask waits for LQAuth.start(): the game, and so the character creator, films and test, start after login.
 *  - LQ1126Intro.isPlaying is also true while the origin film is due (holds the train story, the test and the tutorial;
 *    the film itself does not read it) and while the test is open (holds the tutorial).
 *  - LQIntro.isPlaying is also true until the train story has played (holds the test's own auto-open).
 * Only English Town and a save the intro module marks as new are sequenced; returning players are not delayed. */
(function () {
  'use strict';
  if (window.__LQ114Startup) return;
  const S = (window.__LQ114Startup = { phase: 'boot', log: [] });
  const FILM_START_MS = 10000; // the origin film is skipped if it has not started by then

  // device: same guess as the V113 picker's "recommended" answer, stored before that module reads it
  try {
    if (!/[?&]device=ask\b/.test(location.search) && !localStorage.getItem('lifequest.device')) {
      const mq = (q) => !!(window.matchMedia && matchMedia(q).matches);
      let d = 'pc';
      if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) d = 'tablet';
      else if (mq('(pointer: coarse)')) d = Math.min(screen.width || innerWidth, screen.height || innerHeight) >= 600 ? 'tablet' : 'phone';
      localStorage.setItem('lifequest.device', d);
    }
  } catch {}

  const scene = () => (typeof window.__lifequestGetScene === 'function' ? window.__lifequestGetScene() : null);
  const shown = (el) => !!el && !el.hidden; // #lq-cc and #lq112-panel both toggle the hidden attribute (cheap: this runs every frame while onboarding)
  let filmDueSince = 0, finished = false, gameStarted = false;

  // Current onboarding phase, computed from game state (synchronous, so the wrapped checks never lag behind).
  function phase() {
    if (finished) return 'done';
    if (!gameStarted) return 'boot';
    const s = scene(), g = s && s.store && s.store.game;
    if (!g || !s.player || !s.area) return 'boot';
    if (s.area.id !== 'english-town') return 'free';
    const t = g.tut;
    if (t && (t.done || t.intro === 'old')) return 'done';
    const C = window.LQCreatorUI;
    if ((C && C.hasLook && !C.hasLook()) || shown(document.getElementById('lq-cc'))) return 'character';
    if (!t || !t.intro) {
      const O = window.LQOrigins;
      if (O && O.isPlaying && O.isPlaying(s)) return 'film';
      const seen = !!(O && O.seen && O.seen(s, 'english-town'));
      if (!seen && O) { filmDueSince ||= Date.now(); if (Date.now() - filmDueSince < FILM_START_MS) return 'film'; }
      return 'intro';
    }
    const P = window.LQ112;
    if (P && P.settings && !P.settings().placed) return 'test';
    return shown(document.getElementById('lq112-panel')) ? 'test' : 'done';
  }

  function wrap() {
    const A = window.LQAuth, D = window.LQDevice;
    if (A && typeof A.start === 'function' && D && typeof D.ask === 'function') {
      const start0 = A.start; let once = null;
      A.start = function () { return (once ||= Promise.resolve().then(() => start0.apply(A, arguments))); };
      const ask0 = D.ask;
      D.ask = async function () { const r = await ask0.apply(D, arguments); S.log.push('login'); await A.start(); if (!A.getUser?.() || A.getUser().is_anonymous) throw new Error('A verified account is required.'); gameStarted = true; return r; };
    } else gameStarted = true;
    const C = window.LQ1126Intro;
    if (C && typeof C.isPlaying === 'function') { const c0 = C.isPlaying; C.isPlaying = function () { if (c0.apply(C, arguments)) return true; const p = phase(); return p === 'film' || p === 'test'; }; }
    const I = window.LQIntro;
    if (I && typeof I.isPlaying === 'function') { const i0 = I.isPlaying; I.isPlaying = function () { return i0.apply(I, arguments) || phase() === 'intro'; }; }
  }

  function step() {
    const p = phase();
    if (p !== S.phase) { S.phase = p; S.log.push(`${(performance.now() / 1000).toFixed(1)}s ${p}`); }
    if (p === 'done') { finished = true; return; }
    if (p === 'test') { const P = window.LQ112; if (P && P.open && !P.settings().placed && !shown(document.getElementById('lq112-panel'))) P.open(true); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    try { wrap(); } catch (e) { gameStarted = true; console.warn('[V114 startup] order not applied', e); }
    const timer = setInterval(() => { step(); if (finished) clearInterval(timer); }, 150);
  }, { once: true });
})();

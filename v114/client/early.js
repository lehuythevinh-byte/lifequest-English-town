/* LifeQuest V114 · early coordinator (runs in <head>, before any game module captures the browser APIs).
 * - Every SpeechRecognition instance in the page (old and new modules) is coordinated: only one listens at a time,
 *   and recognition is stopped while an NPC voice is playing so the NPC is never transcribed as the player.
 * - speechSynthesis.speak is observed (speaking state, subtitles) and the learner's speech-rate setting is applied. */
(function () {
  'use strict';
  if (window.LQEarly) return;
  const active = new Set(); const listeners = new Set();
  let speaking = 0, rateFactor = 1, lastText = '';
  try { const s = JSON.parse(localStorage.getItem('lqe-settings') || '{}'); if (s && Number.isFinite(+s.ttsRate)) rateFactor = Math.max(0.5, Math.min(1.5, +s.ttsRate)); } catch (_) {}
  const emit = (type, detail) => { for (const fn of listeners) { try { fn(type, detail); } catch (_) {} } try { window.dispatchEvent(new CustomEvent('lqe:' + type, { detail })); } catch (_) {} };
  const E = window.LQEarly = {
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get speaking() { return speaking > 0 || !!(window.speechSynthesis && window.speechSynthesis.speaking); },
    get listening() { return active.size > 0; },
    get lastSpoken() { return lastText; },
    setRate(f) { rateFactor = Math.max(0.5, Math.min(1.5, +f || 1)); },
    get rate() { return rateFactor; },
    abortAll(except) { for (const r of [...active]) if (r !== except) { try { r.abort(); } catch (_) {} active.delete(r); } },
    stopSpeaking() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) {} speaking = 0; emit('tts', { speaking: false }); },
  };
  const Native = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Native) {
    try {
      class Coordinated extends Native {
        constructor() {
          super();
          this.addEventListener('end', () => { active.delete(this); emit('rec', { listening: active.size > 0 }); });
          this.addEventListener('error', () => { active.delete(this); });
        }
        start() {
          E.abortAll(this);
          if (E.speaking) E.stopSpeaking(); // the learner chose to talk: stop the NPC voice first
          active.add(this); emit('rec', { listening: true });
          try { return super.start(); } catch (e) { active.delete(this); throw e; }
        }
      }
      window.SpeechRecognition = Coordinated; window.webkitSpeechRecognition = Coordinated; E.Native = Native; E.coordinated = true;
    } catch (_) { E.coordinated = false; }
  }
  const synth = window.speechSynthesis;
  if (synth && typeof synth.speak === 'function') {
    const speak = synth.speak.bind(synth);
    synth.speak = function (u) {
      try {
        if (u && !u.__lqe) {
          u.__lqe = true;
          if (Number.isFinite(u.rate)) u.rate = Math.max(0.1, Math.min(10, u.rate * rateFactor));
          u.addEventListener('start', () => { speaking++; lastText = String(u.text || ''); E.abortAll(); emit('tts', { speaking: true, text: lastText }); });
          const done = () => { speaking = Math.max(0, speaking - 1); emit('tts', { speaking: speaking > 0, text: '' }); };
          u.addEventListener('end', done); u.addEventListener('error', done);
        }
      } catch (_) {}
      return speak(u);
    };
  }
})();

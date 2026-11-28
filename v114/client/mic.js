/* LifeQuest V114 · Intelligent Microphone Controller (shared by NPC chat, Speaking Lab and the placement trial).
 * IDLE → LISTENING → TRANSCRIBING → REVIEW → SUBMITTING → AI_RESPONDING → NPC_SPEAKING → IDLE
 * Never starts without a click (unless the learner turned on "listen after NPC"), never auto-sends,
 * pauses while the NPC speaks, lets the learner edit / redo / flag a misrecognition, stops when the chat closes. */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text;
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  const STATE_VI = { IDLE: '🎤 Sẵn sàng', LISTENING: '🔴 Đang nghe… hãy nói', TRANSCRIBING: '✍ Đang nhận diện…', REVIEW: '👀 Kiểm tra câu trước khi gửi', SUBMITTING: '📤 Đang gửi', AI_RESPONDING: '💭 NPC đang trả lời', NPC_SPEAKING: '🔊 NPC đang nói (micro tạm dừng)', ERROR: '⚠ Micro gặp sự cố', UNSUPPORTED: '🚫 Trình duyệt không hỗ trợ nhận diện giọng nói' };
  const ERR_VI = { 'not-allowed': 'Micro đang bị chặn. Bấm biểu tượng ổ khoá trên thanh địa chỉ → cho phép Micro, rồi thử lại.', 'service-not-allowed': 'Trình duyệt không cho phép dịch vụ nhận diện giọng nói ở trang này.', 'audio-capture': 'Không tìm thấy micro (có thể đã rút ra hoặc đang được ứng dụng khác dùng).', network: 'Dịch vụ nhận diện giọng nói cần Internet. Bạn có thể gõ chữ thay thế.', 'no-speech': 'Mình chưa nghe thấy gì. Bấm micro và nói lại nhé (không sao nếu bạn nói chậm).', 'language-not-supported': 'Trình duyệt không hỗ trợ nhận diện tiếng Anh.' };
  let permission = 'unknown';
  try { navigator.permissions?.query({ name: 'microphone' }).then((p) => { permission = p.state; p.onchange = () => { permission = p.state; L.emit('mic-permission', permission); }; }).catch(() => {}); } catch (_) {}
  function create(opts = {}) {
    let rec = null, state = SR() ? 'IDLE' : 'UNSUPPORTED', finalText = '', interim = '', conf = [], alts = [], silenceT = 0, maxT = 0, startedAt = 0, media = null, chunks = [], audioUrl = '', lastSubmit = { k: '', t: 0 }, gotResult = false;
    const set = (s, extra) => { state = s; opts.onState?.(s, extra); };
    const clearTimers = () => { clearTimeout(silenceT); clearTimeout(maxT); };
    const silenceMs = () => 1000 * (L.setting('confidenceMode') ? Math.max(4, +L.setting('silenceSec') || 2.2) : (+L.setting('silenceSec') || 2.2));
    async function startAudio() {
      if (!L.setting('recordAudioForReview') || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return;
      try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); chunks = []; media = new MediaRecorder(stream); media.ondataavailable = (e) => chunks.push(e.data); media.onstop = () => { stream.getTracks().forEach((t) => t.stop()); if (audioUrl) URL.revokeObjectURL(audioUrl); audioUrl = chunks.length ? URL.createObjectURL(new Blob(chunks, { type: media.mimeType })) : ''; opts.onAudio?.(audioUrl); }; media.start(); } catch (_) { media = null; }
    }
    const ctrl = {
      get state() { return state; }, get audioUrl() { return audioUrl; }, get permission() { return permission; },
      supported: () => !!SR(),
      start() {
        if (!SR()) { set('UNSUPPORTED'); opts.onError?.('unsupported', STATE_VI.UNSUPPORTED); return false; }
        if (state === 'LISTENING' || state === 'TRANSCRIBING') { ctrl.stop(); return false; }
        if (state === 'SUBMITTING' || state === 'AI_RESPONDING') return false;
        finalText = ''; interim = ''; conf = []; alts = []; gotResult = false; ctrl.discardAudio();
        const R = SR(); rec = new R();
        rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 3;
        rec.onresult = (e) => {
          gotResult = true; interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) { finalText += (finalText ? ' ' : '') + r[0].transcript.trim(); conf.push(r[0].confidence || 0); alts.push([...r].slice(1).map((a) => a.transcript.trim()).filter(Boolean)); }
            else interim += r[0].transcript;
          }
          set('TRANSCRIBING', { text: (finalText + ' ' + interim).trim() }); opts.onInterim?.((finalText + ' ' + interim).trim());
          clearTimeout(silenceT); silenceT = setTimeout(() => { try { rec.stop(); } catch (_) {} }, silenceMs());
        };
        rec.onerror = (e) => {
          clearTimers();
          if (e.error === 'aborted') return; // stopped on purpose (NPC voice, chat closed, another mic)
          const msg = ERR_VI[e.error] || `Nhận diện giọng nói lỗi (${e.error}).`;
          if (e.error === 'not-allowed') permission = 'denied';
          set(e.error === 'no-speech' ? 'IDLE' : 'ERROR', { error: e.error }); opts.onError?.(e.error, msg);
        };
        rec.onend = () => {
          clearTimers(); try { media && media.state !== 'inactive' && media.stop(); } catch (_) {}
          const text = (finalText || interim).trim();
          if (state === 'ERROR' || state === 'NPC_SPEAKING') return;
          if (text) { set('REVIEW', { text }); opts.onReview?.(text, { confidence: conf.length ? conf.reduce((a, b) => a + b, 0) / conf.length : null, alternatives: alts.flat().slice(0, 3), seconds: (Date.now() - startedAt) / 1000 }); }
          else { set('IDLE'); if (!gotResult) opts.onError?.('no-speech', ERR_VI['no-speech']); }
        };
        try { rec.start(); startedAt = Date.now(); set('LISTENING'); startAudio(); maxT = setTimeout(() => { try { rec.stop(); } catch (_) {} }, 1000 * (+L.setting('maxListenSec') || 15) * (L.setting('confidenceMode') ? 2 : 1)); return true; }
        catch (e) { set('ERROR'); opts.onError?.('start', 'Không bật được micro: ' + (e.message || e)); return false; }
      },
      stop() { clearTimers(); try { rec?.stop(); } catch (_) {} },
      cancel() { clearTimers(); try { rec?.abort(); } catch (_) {} try { media && media.state !== 'inactive' && media.stop(); } catch (_) {} finalText = interim = ''; ctrl.discardAudio(); if (state !== 'UNSUPPORTED') set('IDLE'); },
      discardAudio() { if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = ''; } },
      // duplicate guard: the same sentence twice within 4 s is not sent again
      allowSubmit(text) { const k = T.cmp(text); const now = Date.now(); if (!k || (k === lastSubmit.k && now - lastSubmit.t < 4000)) return false; lastSubmit = { k, t: now }; return true; },
      setState: set,
    };
    // the NPC voice always wins: recognition stops while it plays, then returns to IDLE
    window.LQEarly?.on((type, d) => {
      if (type !== 'tts') return;
      if (d.speaking) { if (['LISTENING', 'TRANSCRIBING'].includes(state)) { try { rec?.abort(); } catch (_) {} } if (!['REVIEW', 'UNSUPPORTED'].includes(state)) set('NPC_SPEAKING'); }
      else if (state === 'NPC_SPEAKING' || state === 'AI_RESPONDING') { set('IDLE'); opts.onNpcDone?.(); }
    });
    return ctrl;
  }
  // ---------------- NPC chat integration ----------------
  function attachChat(chat) {
    if (!SR()) return false;
    const bar = L.h('div', { class: 'lqe-micbar', role: 'status', 'aria-live': 'polite' });
    const pill = L.h('span', { class: 'lqe-mic-state' }, STATE_VI.IDLE);
    const btns = L.h('span', { class: 'lqe-mic-actions', hidden: true });
    const play = L.h('button', { type: 'button', hidden: true, title: 'Nghe lại bản ghi (chỉ trong bộ nhớ, không lưu)' }, '▶ Nghe lại');
    const send = L.h('button', { type: 'button', class: 'primary', title: 'Gửi câu này (Enter)' }, '✓ Gửi');
    const redo = L.h('button', { type: 'button', title: 'Nói lại' }, '↻ Nói lại');
    const wrong = L.h('button', { type: 'button', title: 'Máy nhận diện sai câu tôi nói' }, '⚠ Máy nghe sai');
    const cancel = L.h('button', { type: 'button', title: 'Huỷ' }, '✕');
    btns.append(send, redo, wrong, play, cancel); bar.append(pill, btns);
    const anchor = chat.input?.closest('.input-row, .lq771-input, form') || chat.input?.parentElement;
    (anchor?.parentElement || chat.root).insertBefore(bar, anchor?.nextSibling || null);
    let asr = null;
    const ctrl = create({
      onState: (s, x) => {
        pill.textContent = s === 'TRANSCRIBING' && x?.text ? `✍ "${x.text.slice(-60)}"` : STATE_VI[s] || s;
        bar.dataset.state = s; btns.hidden = s !== 'REVIEW'; chat.micBtn?.classList.toggle('on', s === 'LISTENING' || s === 'TRANSCRIBING');
        chat.listening = s === 'LISTENING' || s === 'TRANSCRIBING';
        if (chat.input) chat.input.placeholder = s === 'LISTENING' ? 'Đang nghe… hãy nói tiếng Anh' : s === 'REVIEW' ? 'Sửa câu nếu cần, rồi bấm Enter hoặc ✓ Gửi' : 'Type in English and press Enter, or press the mic and speak...';
      },
      onInterim: (t) => { if (chat.input) chat.input.value = t; },
      onReview: (text, meta) => { asr = { raw: text, confidence: meta.confidence, alternatives: meta.alternatives, flagged: false }; chat.input.value = text; chat.__lqeInputMode = 'voice'; chat.__lqeAsr = asr; chat.input.focus(); L.emit('mic-transcript', { words: T.words(text).length }); },
      onError: (code, msg) => { chat.append?.('fix', '🎤 ' + msg); L.emit('mic-error', code); },
      onAudio: (url) => { play.hidden = !url; },
      onNpcDone: () => { if (L.setting('autoListenAfterNpc') && chat.npc && !chat.busy) setTimeout(() => chat.npc && ctrl.state === 'IDLE' && ctrl.start(), 400); },
    });
    send.addEventListener('click', () => { const t = chat.input.value.trim(); if (!t || !ctrl.allowSubmit(t)) return; ctrl.setState('SUBMITTING'); chat.__lqeInputMode = 'voice'; chat.__lqeAsr = asr; ctrl.discardAudio(); chat.send(); });
    redo.addEventListener('click', () => { chat.input.value = ''; chat.__lqeAsr = null; chat.__lqeInputMode = 'typed'; ctrl.start(); });
    wrong.addEventListener('click', () => { if (asr) asr.flagged = true; L.Log?.event?.('asr_flag', { code: 'E13', words: T.words(asr?.raw || '').length }); L.emit('asr-flag', {}); chat.append?.('fix', '🎤 Đã ghi nhận lỗi nhận diện (E13). Bạn có thể sửa câu trong ô nhập hoặc bấm ↻ Nói lại. Lỗi này không bị tính điểm.'); chat.input.focus(); });
    cancel.addEventListener('click', () => { ctrl.cancel(); chat.input.value = ''; chat.__lqeAsr = null; chat.__lqeInputMode = 'typed'; });
    play.addEventListener('click', () => { if (ctrl.audioUrl) new Audio(ctrl.audioUrl).play().catch(() => {}); });
    chat.input?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ctrl.state === 'REVIEW') { const t = chat.input.value.trim(); if (t && !ctrl.allowSubmit(t)) { e.preventDefault(); e.stopImmediatePropagation(); return; } ctrl.setState('SUBMITTING'); } }, true);
    chat.micBtn?.addEventListener('click', () => { toggle(chat); chat.input?.focus(); });
    chat.__lqeMic = ctrl; chat.__lqeMicBar = bar;
    chat.rec = { abort: () => ctrl.cancel(), stop: () => ctrl.stop(), start: () => ctrl.start() };
    L.on('turn', () => { if (ctrl.state === 'SUBMITTING') ctrl.setState('AI_RESPONDING'); });
    L.on('reply-drawn', () => { if (ctrl.state === 'AI_RESPONDING' || ctrl.state === 'SUBMITTING') setTimeout(() => { if (!window.LQEarly?.speaking && ['AI_RESPONDING', 'SUBMITTING'].includes(ctrl.state)) ctrl.setState('IDLE'); }, 1200); });
    return true;
  }
  function toggle(chat) {
    const c = chat.__lqeMic; if (!c || chat.busy) return;
    if (c.state === 'LISTENING' || c.state === 'TRANSCRIBING') c.stop(); else { if (c.state !== 'REVIEW') chat.input.value = ''; c.start(); }
  }
  L.Mic = { create, attachChat, toggle, STATE_VI, ERR_VI, get permission() { return permission; },
    onChatOpen(chat) { chat.__lqeMic?.cancel(); if (chat.__lqeMicBar) chat.__lqeMicBar.hidden = false; },
    onChatClose(chat) { chat.__lqeMic?.cancel(); chat.__lqeAsr = null; chat.__lqeInputMode = 'typed'; } };
})();

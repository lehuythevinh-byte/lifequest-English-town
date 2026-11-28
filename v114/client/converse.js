/* LifeQuest V114 · conversation turn (hooked into the existing NPC chat; the RPG dialogue UI stays as it is).
 * Flow: input safety → (V113 arm | offline | Claude via /api/v114/converse) → client output safety → Game State Validator
 * → learning updates (Skill DNA, mistakes, vocabulary, scenario progress) → logs. afterReply() draws the correction card. */
(function () {
  'use strict';
  const L = window.LQE, G = L.game, T = L.Text, Safety = L.Safety;
  const STATUS_MAP = { on_topic: 'relevant', smalltalk: 'smalltalk', topic_shift: 'topic_shift', off_topic: 'off_topic', inappropriate: 'inappropriate', unclear: 'unclear' };
  const LOCAL_SAFETY = ['self_harm', 'violence_intent', 'bullying', 'romance_soft'];
  const DONT_KNOW = /^\s*(i\s*don'?t\s*know|idk|i'?m not sure what to say|help( me)?|hint|\?+|what (should|do) i say|không biết|khong biet|giúp|giup|gợi ý|goi y)\b/i;
  function legacy(data, goalOk, npc, history, wasDone, source) {
    const obj = { reply: data.npcReply, topicStatus: STATUS_MAP[data.contextStatus] || 'relevant', correction: '', vietnameseTip: '', naturalAlternative: '', vocabulary: '', goalDone: !!goalOk, remember: data.remember || '', affinityDelta: data.affinityDelta || 0, mood: data.mood || 'neutral' };
    let l = obj; try { const hk = G.hooks(); if (hk?.normalize) l = hk.normalize(JSON.stringify(obj), wasDone, npc, history); } catch (_) {}
    l.replySource = source; l.moodSource = source.startsWith('Claude') ? 'Claude · NPC tone (validated)' : 'Offline rule · NPC tone';
    return l;
  }
  // Game State Validator: Claude only *suggests* progress. The program decides.
  function validateGoal(text, data, wasDone) {
    if (wasDone) return { ok: false, reason: 'already_done' };
    const s = data.questProgressSuggestion || {};
    if (!(s.achieved && s.objectiveId === 'npc_goal')) return { ok: false, reason: 'not_claimed' };
    if (!['on_topic', 'topic_shift'].includes(data.contextStatus)) return { ok: false, reason: 'context' };
    if (Safety.screenInput(text).injection) return { ok: false, reason: 'injection' };
    const j = window.LQText?.judge?.(text); if (j && !j.ok) return { ok: false, reason: 'quality', hint: window.LQText.hintText(j) };
    return { ok: true };
  }
  async function offline(chat, npc, history, text, wasDone, c, meta, notice, mode) {
    let l;
    try {
      const prov = chat.provider; const Off = G.hooks()?.OfflineProvider;
      const off = prov?.fallback || (Off && prov instanceof Off ? prov : Off ? new Off() : null);
      l = off ? await off.respond(npc, history, text, wasDone, c) : { reply: "Sorry, I can't talk much right now. Could you try again later?", goalDone: false, affinityDelta: 0 };
    } catch (_) { l = { reply: "Sorry, could you say that again?", goalDone: false, affinityDelta: 0 }; }
    const data = L.Validator.fallbackResponse({ studentText: text, inputMode: mode }, 'offline');
    data.npcReply = l.reply;
    if (data.grammarStatus === 'incorrect') { l.correction = ''; l.vietnameseTip = ''; l.naturalAlternative = ''; } // the V114 card shows it once
    const scen = meta?.scenario ? L.Scenarios.evaluate(meta.scenario, text, null) : null;
    if (scen?.newly?.length) { const line = meta.scenario.scenario.offline?.[scen.newly[scen.newly.length - 1]]; if (line) l.reply = line; }
    else if (meta?.scenario && DONT_KNOW.test(text)) l.reply = meta.scenario.scenario.offline?.hint || l.reply;
    l.replySource = '📴 Ngoại tuyến · câu soạn sẵn (không phải AI)';
    l.notice = [notice, l.notice].filter(Boolean).join(' | ');
    l.__v114 = { kind: 'offline', data, text, mode, meta, scen };
    return l;
  }
  // The game re-normalises the returned object (jt), which drops extra fields, so the V114 turn data is kept on the chat.
  L.respond = async function (chat, npc, history, text, wasDone, c) {
    const l = await respondInner(chat, npc, history, text, wasDone, c);
    chat.__lqeTurn = (l && l.__v114) || null;
    return l;
  };
  async function respondInner(chat, npc, history, text, wasDone, c) {
    const t0 = performance.now();
    let mode = chat.__lqeInputMode === 'voice' ? 'voice' : 'typed'; chat.__lqeInputMode = 'typed';
    const asr = chat.__lqeAsr || null; chat.__lqeAsr = null;
    if (asr) { asr.edited = T.cmp(asr.raw) !== T.cmp(text); if (T.jaccard(T.words(asr.raw), T.words(text)) < 0.3) mode = 'typed'; }
    const research = L.Research?.current?.(); const arm = research?.status === 'running' && research.arm === 'V113' ? 'V113' : 'V114';
    const { ctx, meta } = L.Context.build(chat, npc, history, c);
    const hintLevel = L.Hints?.levelFor?.(npc.id) || 0;
    const base = { mapKey: meta.mapKey, mapId: meta.mapId, npcId: npc.id, npcName: meta.npcName, level: meta.level, taskId: ctx.quest.id, questStage: ctx.quest.stage, inputMode: mode, hintCount: hintLevel, rawText: asr?.raw || text, studentText: text, arm };
    // 1 · input safety (nothing blocked ever reaches Claude)
    const screen = Safety.screenInput(text);
    if (screen.level === 'block' || (screen.level === 'caution' && screen.categories.some((x) => LOCAL_SAFETY.includes(x)))) {
      L.Log.safety('input', screen, { mapKey: meta.mapKey, npcId: npc.id });
      const rec = Safety.recovery(screen.categories);
      const data = L.Validator.fallbackResponse({ studentText: '', offlineLine: rec.en }, 'safety');
      const l = legacy({ ...data, contextStatus: 'smalltalk', mood: screen.support ? 'worried' : 'calm' }, false, npc, history, wasDone, '🛡 Bộ lọc an toàn V114');
      l.reply = rec.en; l.notice = rec.vi;
      l.__v114 = { kind: 'safety', data, text: '', mode, meta, screen };
      L.Log.turn({ ...base, studentText: '', rawText: '', npcReply: rec.en, source: 'safety', verdict: 'BLOCK', safetyCategories: screen.categories, latencyMs: Math.round(performance.now() - t0) });
      return l;
    }
    if (screen.pii.length) { L.Log.safety('input', screen, { mapKey: meta.mapKey, npcId: npc.id }); L.toast(Safety.RECOVERY.pii.vi, 'warn', 6000); }
    const sendText = screen.redacted;
    // 2 · V113 comparison arm (only inside a playtest session that selected it)
    if (arm === 'V113') {
      let l; try { l = await chat.provider.respond(npc, history, sendText, wasDone, c); } catch (e) { l = { reply: 'Sorry, could you say that again?', goalDone: false }; }
      l.__v114 = { kind: 'v113', text: sendText, mode, meta };
      L.Log.turn({ ...base, npcReply: l.reply, corrected: l.correction || '', source: 'v113', verdict: 'V113', latencyMs: Math.round(performance.now() - t0) });
      return l;
    }
    // 3 · offline (no AI promised)
    if (!L.Net.aiAvailable()) {
      const l = await offline(chat, npc, history, sendText, wasDone, c, meta, L.Net.state === 'disabled' ? 'AI chưa được bật trên máy chủ; đây là câu trả lời soạn sẵn.' : 'Đang ngoại tuyến; đây là câu trả lời soạn sẵn, không phải AI.', mode);
      after(l, base, t0, sendText, mode, asr, hintLevel, meta);
      L.Log.turn({ ...base, npcReply: l.reply, corrected: l.__v114.data.correctedSentence, grammarStatus: l.__v114.data.grammarStatus, errorTypes: l.__v114.data.errorTypes, correctionSource: 'local', source: 'offline', verdict: 'OFFLINE', latencyMs: Math.round(performance.now() - t0), taskResult: l.__v114.scen?.taskResult });
      return l;
    }
    // 4 · Claude
    let res;
    try { res = await L.Net.post('/api/v114/converse', { text: sendText, inputMode: mode, context: ctx }, { timeoutMs: 30000 }); }
    catch (e) {
      const l = await offline(chat, npc, history, sendText, wasDone, c, meta, `${e.messageVi || 'Lỗi AI'} (mã ${e.code || 'E14'})`, mode);
      after(l, base, t0, sendText, mode, asr, hintLevel, meta);
      L.Log.turn({ ...base, npcReply: l.reply, source: 'offline', verdict: 'ERROR', errorCode: e.code || 'E14', latencyMs: e.latencyMs ?? Math.round(performance.now() - t0) });
      return l;
    }
    let data = res.data;
    // defence in depth: the client re-screens everything it will display or speak
    const out = Safety.screenOutput([data.npcReply, data.explanation, data.naturalAlternative, data.similarExample, data.correctedSentence, ...(data.errors || []).map((x) => x.explanationVi)].join(' \n '));
    if (out.level === 'block') { L.Log.safety('output', out, { mapKey: meta.mapKey, npcId: npc.id }); data = L.Validator.fallbackResponse({ studentText: sendText, inputMode: mode, offlineLine: Safety.recovery(['output']).en }, 'client_output_block'); res.verdict = 'BLOCK'; }
    if (res.safety?.categories?.length) L.Log.safety('input', { level: res.safety.level, categories: res.safety.categories }, { mapKey: meta.mapKey, npcId: npc.id, server: true });
    const g = validateGoal(sendText, data, wasDone);
    const source = res.source === 'claude' ? `Claude Haiku 4.5 · V114 ${res.verdict}` : res.source === 'safety' ? '🛡 Bộ lọc an toàn V114' : '📴 Phản hồi dự phòng (không phải AI)';
    const l = legacy(data, g.ok, npc, history, wasDone, source);
    if (!g.ok && g.hint && data.questProgressSuggestion?.achieved) l.notice = g.hint.replace(/\n/g, ' ');
    if (res.safety?.noticeVi) l.notice = [l.notice, res.safety.noticeVi].filter(Boolean).join(' | ');
    const scen = meta.scenario ? L.Scenarios.evaluate(meta.scenario, sendText, res) : null;
    l.__v114 = { kind: res.source === 'claude' ? 'claude' : res.source, data, res, text: sendText, mode, meta, goal: g, scen, asr };
    after(l, base, t0, sendText, mode, asr, hintLevel, meta);
    l.__v114.turnId = L.Log.turn({ ...base, npcReply: data.npcReply, corrected: data.correctedSentence, grammarStatus: data.grammarStatus, errorTypes: data.errorTypes, intentPreserved: data.intentPreserved, correctionSource: data.correctionSource || (res.source === 'claude' ? 'claude' : 'local'), explanation: data.explanation, source: res.source, verdict: res.verdict, codes: res.codes, latencyMs: res.clientLatencyMs, taskResult: scen?.taskResult, asrFlagged: !!asr?.flagged });
    return l;
  }
  function after(l, base, t0, text, mode, asr, hintLevel, meta) {
    const v = l.__v114; if (!v) return;
    try { L.Profile?.recordTurn?.({ text, mode, data: v.data, asr, hintLevel, level: base.level, mapKey: base.mapKey }); } catch (e) { console.warn(e); }
    try { if (v.data?.grammarStatus === 'incorrect') L.Mistakes?.record?.(text, v.data, base); } catch (e) { console.warn(e); }
    try { L.Vocab?.noticeUse?.(text, v.data); } catch (_) {}
    if (DONT_KNOW.test(text)) L.Hints?.escalate?.(base.npcId, meta);
    L.emit('turn', { ...base, kind: v.kind, verdict: v.res?.verdict });
  }
  // ---------------- UI drawn under the existing chat messages ----------------
  const TYPE_VI = () => L.Grammar.TYPE_VI;
  function highlight(original, errors) {
    const wrap = L.h('span', { class: 'lqe-orig' }); let pos = 0;
    const spans = (errors || []).filter((e) => e.start >= 0 && e.end > e.start).sort((a, b) => a.start - b.start);
    for (const e of spans) { if (e.start < pos) continue; wrap.append(original.slice(pos, e.start), L.h('mark', { class: 'lqe-err lqe-t-' + e.type, title: `${TYPE_VI()[e.type] || e.type}: ${e.wrong} → ${e.right}` }, original.slice(e.start, e.end))); pos = e.end; }
    wrap.append(original.slice(pos)); return wrap;
  }
  function card(v, chat) {
    const d = v.data; if (!d) return null;
    const src = d.correctionSource === 'local' || v.kind === 'offline' ? '📴 Bộ quy tắc cục bộ' : d.correctionSource === 'withheld' ? '⚠ Đã ẩn bản sửa (không giữ nghĩa)' : 'Claude Haiku 4.5 (đã kiểm định)';
    if (d.grammarStatus === 'correct') return L.h('div', { class: 'lqe-card lqe-ok' }, L.h('b', null, '✓ Câu của bạn đúng.'), d.naturalAlternative ? L.h('div', { class: 'lqe-alt' }, '💡 Cách nói khác (không bắt buộc): ', L.h('i', null, d.naturalAlternative)) : null, L.h('small', { class: 'lqe-src' }, src));
    if (d.grammarStatus === 'unclear') return L.h('div', { class: 'lqe-card lqe-unclear' }, L.h('b', null, '❓ Ý của bạn chưa rõ'), d.clarifyQuestion ? L.h('div', null, d.clarifyQuestion) : null, L.h('small', { class: 'lqe-src' }, src));
    if (d.grammarStatus !== 'incorrect' || !d.correctedSentence) return d.localCheck?.status === 'no_rule_match' && v.kind === 'offline' ? L.h('div', { class: 'lqe-card lqe-muted' }, L.h('small', null, 'Ngoại tuyến: bộ quy tắc không phát hiện lỗi (không đảm bảo câu hoàn toàn đúng).')) : null;
    const asrOnly = (d.errors || []).length && d.errors.every((e) => e.type === 'asr');
    const conf = Math.round((1 - (d.uncertainty ?? 0.5)) * 100);
    const c = L.h('div', { class: 'lqe-card' + (asrOnly ? ' lqe-asr' : '') },
      L.h('div', { class: 'lqe-row' }, L.h('span', { class: 'lqe-k' }, 'Câu gốc'), highlight(v.text, d.errors)),
      L.h('div', { class: 'lqe-row' }, L.h('span', { class: 'lqe-k' }, 'Sửa tối thiểu'), L.h('b', { class: 'lqe-fixed' }, d.correctedSentence)),
      L.h('div', { class: 'lqe-chips' }, (d.errorTypes || []).map((t) => L.h('span', { class: 'lqe-chip lqe-t-' + t }, TYPE_VI()[t] || t)), L.h('span', { class: 'lqe-chip ' + (d.intentPreserved === false ? 'bad' : 'good') }, d.intentPreserved === false ? 'Nghĩa có thể đổi' : 'Giữ nguyên ý'), v.kind === 'claude' ? L.h('span', { class: 'lqe-chip' }, `Độ chắc chắn ~${conf}%`) : null),
      (d.errors || []).slice(0, 3).map((e) => L.h('div', { class: 'lqe-expl' }, L.h('b', null, `${e.wrong || '…'} → ${e.right || '…'}`), ' · ', e.explanationVi || '', e.rule ? L.h('span', { class: 'lqe-rule' }, ` (${e.rule})`) : null)),
      asrOnly ? L.h('div', { class: 'lqe-note' }, '🎤 Có thể do máy nghe nhầm, không tính là lỗi của bạn.') : null,
      d.naturalAlternative ? L.h('div', { class: 'lqe-alt' }, '💡 Tự nhiên hơn: ', L.h('i', null, d.naturalAlternative)) : null,
      d.similarExample ? L.h('div', { class: 'lqe-alt' }, '📝 Ví dụ tương tự: ', L.h('i', null, d.similarExample)) : null,
      L.h('small', { class: 'lqe-src' }, src));
    return c;
  }
  function reportButton(v, chat, npc) {
    const b = L.h('button', { type: 'button', class: 'lqe-report-btn', title: 'Báo lỗi phản hồi AI / yêu cầu giải thích', 'aria-label': 'Báo lỗi phản hồi' }, '⚑');
    b.addEventListener('click', (ev) => { ev.stopPropagation(); openReport(b, v, chat, npc); });
    return b;
  }
  function openReport(anchor, v, chat, npc) {
    document.querySelector('.lqe-pop')?.remove();
    const note = L.h('input', { type: 'text', maxlength: 200, placeholder: 'Ghi chú (không bắt buộc)', 'aria-label': 'Ghi chú' });
    note.addEventListener('keydown', (e) => e.stopPropagation()); note.addEventListener('keyup', (e) => e.stopPropagation());
    const pop = L.h('div', { class: 'lqe-pop', role: 'dialog', 'aria-label': 'Báo lỗi phản hồi AI' },
      L.h('b', null, 'Phản hồi này có vấn đề gì?'),
      L.h('div', { class: 'lqe-reasons' }, L.Errors.REPORT_REASONS.map((r) => L.h('button', { type: 'button', onclick: () => submit(r) }, r.vi))), note,
      L.h('button', { type: 'button', class: 'lqe-close', onclick: () => pop.remove() }, 'Đóng'));
    anchor.closest('.npc')?.after(pop) || anchor.after(pop);
    async function submit(r) {
      const d = v.data || {};
      const rec = L.Log.report({ reason: r.id, code: r.code, note: note.value, turnId: v.turnId, mapKey: v.meta?.mapKey, npcId: npc?.id, studentText: v.text, npcReply: d.npcReply, corrected: d.correctedSentence, source: v.kind });
      pop.replaceChildren(L.h('b', null, '✓ Đã ghi nhận. Cảm ơn bạn!'), L.h('div', null, 'Bạn có muốn AI xem xét lại phản hồi này không? (Bản xem xét lại cũng chưa chắc đúng.)'),
        L.h('button', { type: 'button', onclick: () => askReview(rec, r, pop) }, '🔁 Yêu cầu giải thích / sửa lại'), L.h('button', { type: 'button', class: 'lqe-close', onclick: () => pop.remove() }, 'Không, cảm ơn'));
    }
    async function askReview(rec, r, pop) {
      if (!L.Net.aiAvailable()) { pop.replaceChildren(L.h('div', null, '📴 Đang ngoại tuyến, chưa thể xem xét lại. Báo cáo đã được lưu để giáo viên kiểm tra.')); return; }
      pop.replaceChildren(L.h('div', { class: 'lqe-loading' }, 'Đang xem xét lại…'));
      try {
        const d = v.data || {};
        const out = await L.Net.post('/api/v114/review', { reason: r.id, note: note.value, studentText: v.text, earlier: { npcReply: d.npcReply, correctedSentence: d.correctedSentence, explanation: d.explanation }, context: L.Context.build(chat, npc, chat.history, chat.situation ? chat.situation(npc) : {}).ctx });
        const x = out.data;
        pop.replaceChildren(L.h('b', null, x.verdict === 'revised' ? '🔁 Bản xem xét lại (chưa xác minh)' : '✓ AI cho rằng phản hồi ban đầu đúng'), L.h('div', null, x.explanationVi),
          x.verdict === 'revised' && x.revisedCorrection ? L.h('div', null, 'Câu sửa đề xuất: ', L.h('b', null, x.revisedCorrection)) : null,
          x.verdict === 'revised' && x.revisedReply ? L.h('div', null, 'Lời NPC đề xuất: ', L.h('i', null, x.revisedReply)) : null,
          out.codes?.length ? L.h('small', null, 'Một phần bản sửa đã bị ẩn vì làm đổi nghĩa câu của bạn.') : null,
          L.h('small', null, 'Đây là ý kiến thứ hai, không phải đáp án chắc chắn. Giáo viên có thể kiểm tra trong hàng đợi.'), L.h('button', { type: 'button', class: 'lqe-close', onclick: () => pop.remove() }, 'Đóng'));
        L.Log.updateReport(rec.id, { revised: (L.Research?.current?.()?.consent?.text || !L.Research?.current?.()) ? { verdict: x.verdict, explanationVi: x.explanationVi, revisedCorrection: x.revisedCorrection, revisedReply: x.revisedReply, unverified: true } : { verdict: x.verdict, unverified: true } });
      } catch (e) { pop.replaceChildren(L.h('div', null, `${e.messageVi || 'Không xem xét lại được.'} Báo cáo vẫn được lưu.`), L.h('button', { type: 'button', class: 'lqe-close', onclick: () => pop.remove() }, 'Đóng')); }
    }
  }
  L.afterReply = function (chat, node, l, text, npc) {
    const v = (l && l.__v114) || chat.__lqeTurn; chat.__lqeTurn = null; if (!v || !node) return;
    let me = node.previousElementSibling; while (me && !me.classList.contains('me')) me = me.previousElementSibling;
    if (chat.teacherOn && me && v.data) { const c = card(v, chat); if (c) me.after(c); }
    const badge = L.h('span', { class: 'lqe-badge lqe-' + (v.kind || 'x'), title: v.res ? (v.res.validation || []).filter((c) => c.status !== 'pass').map((c) => `${c.name}: ${c.status}${c.code ? ' ' + c.code : ''}`).join('\n') || 'Tất cả kiểm tra đạt' : '' }, v.kind === 'claude' ? `V114 · ${v.res?.verdict}` : v.kind === 'offline' ? '📴 ngoại tuyến' : v.kind === 'safety' ? '🛡 an toàn' : v.kind === 'v113' ? 'V113 (so sánh)' : v.kind);
    node.append(badge);
    if (v.kind !== 'safety') node.append(reportButton(v, chat, npc));
    if (v.data?.vocabularySuggestions?.length) node.after(L.h('div', { class: 'lqe-vocab-row' }, '📖 ', v.data.vocabularySuggestions.map((s) => L.h('button', { type: 'button', class: 'lqe-chip', title: 'Lưu vào ôn tập', onclick: (ev) => { ev.stopPropagation(); L.Vocab?.add?.({ word: s.word, vi: s.meaningVi, contextSentence: v.data.npcReply, mapKey: v.meta?.mapKey, source: 'npc_suggestion' }); ev.currentTarget.disabled = true; ev.currentTarget.textContent = '✓ ' + s.word; } }, `${s.word} · ${s.meaningVi}`))));
    if (v.scen?.newly?.length) L.Scenarios.announce(chat, v.scen);
    L.Hints?.refresh?.(chat);
    L.emit('reply-drawn', { chat, v });
  };
  L.onChatOpen = (chat, npc) => { try { L.Hints?.attach?.(chat, npc); L.Scenarios?.onChatOpen?.(chat, npc); L.Mic?.onChatOpen?.(chat); } catch (e) { console.warn(e); } };
  L.onChatClose = (chat) => { try { L.Mic?.onChatClose?.(chat); document.querySelector('.lqe-pop')?.remove(); } catch (_) {} };
  L.onNpcSpoke = () => {};
})();

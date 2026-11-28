/* LifeQuest V114 · Research KPI Dashboard, AI Error Review (human labels), Before & After Comparison.
 * Every rate shows its numerator and denominator. Unreviewed records are never counted as right or wrong.
 * Real playtest data and simulated test data are kept apart and labelled. */
(function () {
  'use strict';
  const L = window.LQE;
  const LV = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5 };
  async function load(filter = {}) {
    const [events, surveys, reviews, reports, imported] = await Promise.all(['events', 'surveys', 'reviews', 'reports', 'imported'].map((s) => L.Store.all(s).catch(() => [])));
    const imp = imported.flatMap((x) => x.events || []); const impS = imported.flatMap((x) => x.surveys || []); const impR = imported.flatMap((x) => x.reviews || []);
    const ok = (e) => (!filter.study || e.studyId === filter.study) && (!filter.arm || (e.arm || 'V114') === filter.arm) && (!filter.from || e.t >= filter.from) && (!filter.to || e.t <= filter.to);
    const allEv = dedupe([...events, ...imp]);
    return { events: allEv.filter(ok), surveys: dedupe([...surveys, ...impS]).filter(ok), reviews: new Map(dedupe([...reviews, ...impR]).map((r) => [r.id, r])), reports: reports.filter(ok) };
  }
  const dedupe = (rows) => { const m = new Map(); for (const r of rows) if (r && r.id) m.set(r.id, r); return [...m.values()]; };
  function kpis({ events, surveys, reviews, reports }) {
    const by = (t) => events.filter((e) => e.type === t);
    const turns = by('turn'); const starts = by('scenario_start'); const ends = by('scenario_end');
    const ind = ends.filter((e) => e.taskResult === 'completed_independent').length, asst = ends.filter((e) => e.taskResult === 'completed_assisted').length;
    const rv = turns.map((t) => reviews.get(t.id)).filter(Boolean);
    const rate = (key, pred = (r) => r[key] === true) => { const den = rv.filter((r) => r[key] === true || r[key] === false); return { num: den.filter(pred).length, den: den.length, unreviewed: turns.length - den.length }; };
    const lat = turns.filter((t) => t.aiProvider === 'anthropic' && Number.isFinite(t.responseLatencyMs)).map((t) => t.responseLatencyMs);
    const lik = surveys.flatMap((s) => Object.values(s.likert || {})).filter((x) => x >= 1 && x <= 5);
    const placements = by('placement_end'); const pp = {};
    for (const p of placements) { (pp[p.anonStudentId] ||= {})[p.kind] = p; }
    const pairs = Object.values(pp).filter((x) => x.pre && x.post);
    return {
      participants: new Set(by('session_start').map((e) => e.anonStudentId)).size, sessions: by('session_start').length, scenarios: starts.length, turns: turns.length,
      micTurns: turns.filter((t) => t.inputMode === 'voice').length, micFlags: by('asr_flag').length,
      completion: { ind, asst, started: starts.length, notDone: Math.max(0, starts.length - ind - asst) },
      context: rate('contextOk'), grammar: rate('grammarOk'), meaning: rate('meaningOk'), falseCorr: rate('falseCorrection'), level: rate('levelOk'),
      safety: reports.filter((r) => r.type === 'safety').length,
      latency: { n: lat.length, p50: L.median(lat), p95: L.quantile(lat, 0.95), p99: L.quantile(lat, 0.99) },
      apiErrors: { num: turns.filter((t) => /E14|E12/.test(t.errorCode || '')).length, den: turns.length },
      hints: { num: turns.reduce((a, t) => a + (t.hintCount || 0), 0), den: turns.length },
      satisfaction: { mean: lik.length ? lik.reduce((a, b) => a + b, 0) / lik.length : null, n: lik.length, surveys: surveys.length },
      progress: { pairs: pairs.length, mean: pairs.length ? pairs.reduce((a, x) => a + ((LV[x.post.overall] || 0) - (LV[x.pre.overall] || 0)), 0) / pairs.length : null },
      wordHelper: { lookups: by('word_lookup').length, wrong: reports.filter((r) => r.code === 'E15').length },
    };
  }
  const fmtRate = (r) => (r.den ? `${L.pct(r.num, r.den)} (${r.num}/${r.den})` : `— (0 đã đánh giá)`);
  const ms = (x) => (x === null || x === undefined ? '—' : (x / 1000).toFixed(2) + ' s');
  function filters(root, onChange) {
    const h = L.h; const study = h('select', null, h('option', { value: '' }, 'Mọi nghiên cứu'), (L.Study?.all() || []).map((s) => h('option', { value: s.id }, s.id)));
    const arm = h('select', null, h('option', { value: '' }, 'Mọi phiên bản'), h('option', { value: 'V114' }, 'V114'), h('option', { value: 'V113' }, 'V113'));
    const from = h('input', { type: 'date' }), to = h('input', { type: 'date' });
    const get = () => ({ study: study.value, arm: arm.value, from: from.value ? new Date(from.value).getTime() : 0, to: to.value ? new Date(to.value).getTime() + 86399999 : 0 });
    for (const x of [study, arm, from, to]) x.addEventListener('change', () => onChange(get()));
    root.append(h('div', { class: 'lqe-filters' }, study, arm, h('label', null, 'Từ ', from), h('label', null, 'đến ', to)));
    return get;
  }
  L.Dashboard = { load, kpis };
  L.page({ id: 'dashboard', group: 'research', icon: '📊', title: 'Dashboard nghiên cứu', locked: true, render(root) {
    const h = L.h; const out = h('div');
    root.append(h('p', { class: 'lqe-lead' }, 'Chỉ dùng dữ liệu thử nghiệm thật đã có đồng ý (trên máy này + tệp đã nhập). Công thức hiển thị cùng tử số/mẫu số. Bản ghi chưa được người đánh giá xem xét không bị xếp vào đúng hay sai.'));
    const get = filters(root, draw); root.append(out); draw(get());
    async function draw(f) {
      out.replaceChildren(h('div', { class: 'lqe-loading' }, 'Đang tính…'));
      const k = kpis(await load(f));
      if (!k.turns && !k.sessions) { out.replaceChildren(h('div', { class: 'lqe-empty' }, 'Chưa có dữ liệu thử nghiệm thật. Hãy tạo phiên trong "Trung tâm thử nghiệm học sinh". Dashboard không hiển thị số liệu giả.')); return; }
      const c = k.completion; const C = (label, value, formula) => h('div', { class: 'lqe-kpi', title: formula }, h('b', null, value), h('span', null, label), h('small', null, formula));
      out.replaceChildren(
        h('div', { class: 'lqe-kpis' }, C('Học sinh tham gia', k.participants, 'Số mã HS khác nhau có phiên'), C('Phiên thử nghiệm', k.sessions, 'Số phiên đã bắt đầu'), C('Tình huống đã bắt đầu', k.scenarios, 'scenario_start'), C('Lượt hội thoại', k.turns, 'Số lượt NPC'), C('Lượt dùng micro', k.micTurns, `inputMode = voice · ${k.micFlags} lần báo máy nghe sai`)),
        h('div', { class: 'lqe-kpis' }, C('Hoàn thành độc lập', fmtRate({ num: c.ind, den: c.started }), 'Hoàn thành độc lập / Tình huống đã bắt đầu × 100%'), C('Hoàn thành có hỗ trợ', fmtRate({ num: c.asst, den: c.started }), 'Hoàn thành có hỗ trợ / Đã bắt đầu × 100%'), C('Chưa hoàn thành', fmtRate({ num: c.notDone, den: c.started }), '(Đã bắt đầu − Hoàn thành) / Đã bắt đầu'), C('Tỉ lệ hoàn thành', fmtRate({ num: c.ind + c.asst, den: c.started }), 'Số tình huống hoàn thành / Tổng số đã bắt đầu × 100%')),
        h('div', { class: 'lqe-kpis' }, C('AI đúng ngữ cảnh', fmtRate(k.context), `Đúng ngữ cảnh / Đã đánh giá × 100% · ${k.context.unreviewed} lượt chưa đánh giá`), C('Sửa đúng ngữ pháp', fmtRate(k.grammar), 'Bản sửa đúng / Bản sửa đã đánh giá'), C('Giữ nguyên nghĩa', fmtRate(k.meaning), 'Câu sửa giữ nghĩa / Câu sửa đã đánh giá'), C('Tỉ lệ sửa oan', fmtRate(k.falseCorr), 'Sửa câu đúng / Lượt đã đánh giá có nhận định'), C('Phù hợp trình độ', fmtRate(k.level), 'Phù hợp / Đã đánh giá')),
        h('div', { class: 'lqe-kpis' }, C('Sự cố an toàn', k.safety, 'Số sự kiện an toàn đã ghi (không lưu nội dung)'), C('Thời gian phản hồi trung vị', ms(k.latency.p50), `n = ${k.latency.n} lượt Claude`), C('P95 / P99', `${ms(k.latency.p95)} / ${ms(k.latency.p99)}`, 'Phân vị 95 và 99'), C('Lỗi API', fmtRate(k.apiErrors), 'Lượt có mã E14/E12 / Tổng lượt'), C('Gợi ý / lượt', k.hints.den ? (k.hints.num / k.hints.den).toFixed(2) : '—', 'Tổng số gợi ý / Tổng lượt'), C('Hài lòng (1–5)', k.satisfaction.mean ? k.satisfaction.mean.toFixed(2) : '—', `${k.satisfaction.n} câu trả lời từ ${k.satisfaction.surveys} phiếu`), C('Tiến bộ trước–sau', k.progress.mean === null ? '—' : (k.progress.mean >= 0 ? '+' : '') + k.progress.mean.toFixed(2) + ' bậc', `${k.progress.pairs} HS có cả bài đầu vào và đầu ra`)),
        h('p', { class: 'lqe-muted' }, 'Giới hạn: mẫu nhỏ và không ngẫu nhiên; tỉ lệ đúng phụ thuộc số lượt đã được người đánh giá xem xét; tiến bộ trước–sau chưa loại trừ yếu tố khác (thời gian học, làm quen bài).'));
    }
  } });
  L.page({ id: 'review', group: 'research', icon: '🧐', title: 'Đánh giá lỗi AI', locked: true, render(root) {
    const h = L.h; const E = L.Errors;
    root.append(h('p', { class: 'lqe-lead' }, 'Người đánh giá xem từng lượt (đã ẩn danh) và ghi nhận: đúng ngữ cảnh, sửa đúng, giữ nghĩa, sửa oan, phù hợp trình độ, mã lỗi E01–E20. Chỉ các lượt có nhãn mới được tính vào dashboard.'));
    const list = h('div'); root.append(list);
    (async () => {
      const { events, reviews } = await load({}); const turns = events.filter((e) => e.type === 'turn').sort((a, b) => b.t - a.t).slice(0, 200);
      const local = await L.Store.all('turns').catch(() => []); const textOf = new Map(local.map((t) => [t.id, t]));
      if (!turns.length) { list.append(h('div', { class: 'lqe-empty' }, 'Chưa có lượt hội thoại nghiên cứu để đánh giá.')); return; }
      for (const t of turns) {
        const r = reviews.get(t.id) || { id: t.id, t: t.t, sessionId: t.sessionId, arm: t.arm };
        const tx = textOf.get(t.id) || {};
        const tri = (key, label) => h('span', { class: 'lqe-tri' }, label + ': ', ['true', 'false', ''].map((v) => { const b = h('input', { type: 'radio', name: t.id + key, checked: String(r[key] ?? '') === v }); b.addEventListener('change', () => { r[key] = v === '' ? null : v === 'true'; persist(); }); return h('label', null, b, { true: 'Có', false: 'Không', '': 'Chưa' }[v]); }));
        const code = h('select', null, h('option', { value: '' }, 'Mã lỗi…'), Object.entries(E.CODES).map(([k, v]) => h('option', { value: k, selected: r.code === k }, `${k} · ${v.vi}`)));
        code.addEventListener('change', () => { r.code = code.value; persist(); });
        const note = h('input', { type: 'text', placeholder: 'Ghi chú người đánh giá', value: r.note || '' }); note.addEventListener('keydown', (e) => e.stopPropagation()); note.addEventListener('change', () => { r.note = note.value; persist(); });
        function persist() { r.reviewedAt = Date.now(); L.Store.put('reviews', { ...r }); }
        list.append(h('div', { class: 'lqe-card' }, h('div', { class: 'lqe-muted' }, `${L.fmtTime(t.t)} · ${t.arm} · ${t.mapKey} · NPC ${t.npcId} · ${t.inputMode} · ${t.verdict || ''} ${t.errorCode || ''}`),
          h('div', null, 'HS: ', h('i', null, t.confirmedTranscript || tx.studentText || '[không lưu văn bản]')), h('div', null, 'NPC: ', t.aiResponse || tx.npcReply || '[không lưu văn bản]'), (t.grammarCorrection || tx.corrected) ? h('div', null, 'Sửa: ', h('b', null, t.grammarCorrection || tx.corrected)) : null,
          h('div', { class: 'lqe-filters' }, tri('contextOk', 'Đúng ngữ cảnh'), tri('grammarOk', 'Sửa đúng'), tri('meaningOk', 'Giữ nghĩa'), tri('falseCorrection', 'Sửa oan'), tri('levelOk', 'Hợp trình độ')), h('div', { class: 'lqe-filters' }, code, note)));
      }
    })();
  } });
  L.page({ id: 'compare', group: 'research', icon: '⚖', title: 'So sánh V113 – V114', locked: true, render(root) {
    const h = L.h;
    root.append(h('p', { class: 'lqe-lead' }, 'So sánh cùng tiêu chí. Phần A: dữ liệu học sinh thật (phiên chọn V113 hoặc V114). Phần B: kết quả bộ kiểm thử tự động (giả lập), không phải dữ liệu học sinh.'));
    const a = h('div'), b = h('div'); root.append(h('h3', null, 'A. Thử nghiệm thật'), a, h('h3', null, 'B. Kiểm thử giả lập / API'), b);
    (async () => {
      const all = await load({}); const res = {};
      for (const arm of ['V113', 'V114']) res[arm] = kpis({ events: all.events.filter((e) => (e.arm || 'V114') === arm), surveys: all.surveys.filter((s) => (s.arm || 'V114') === arm), reviews: all.reviews, reports: all.reports.filter((r) => (r.arm || 'V114') === arm) });
      const rows = [['Lượt hội thoại', (k) => k.turns], ['Tỉ lệ hoàn thành', (k) => fmtRate({ num: k.completion.ind + k.completion.asst, den: k.completion.started })], ['Đúng ngữ cảnh', (k) => fmtRate(k.context)], ['Sửa đúng ngữ pháp', (k) => fmtRate(k.grammar)], ['Giữ nguyên nghĩa', (k) => fmtRate(k.meaning)], ['Sửa oan', (k) => fmtRate(k.falseCorr)], ['Phù hợp trình độ', (k) => fmtRate(k.level)], ['Lỗi API', (k) => fmtRate(k.apiErrors)], ['Thời gian phản hồi (trung vị)', (k) => ms(k.latency.p50)], ['P95', (k) => ms(k.latency.p95)], ['Gợi ý / lượt', (k) => (k.hints.den ? (k.hints.num / k.hints.den).toFixed(2) : '—')], ['Hài lòng', (k) => (k.satisfaction.mean ? `${k.satisfaction.mean.toFixed(2)} (n=${k.satisfaction.n})` : '—')], ['Word Helper bị báo sai', (k) => `${k.wordHelper.wrong}/${k.wordHelper.lookups}`]];
      if (!res.V113.turns && !res.V114.turns) a.append(h('div', { class: 'lqe-empty' }, 'Chưa có dữ liệu thật cho cả hai phiên bản. Không hiển thị biểu đồ tăng trưởng giả.'));
      else a.append(h('table', { class: 'lqe-table' }, h('tr', null, h('th', null, 'Chỉ số'), h('th', null, 'V113'), h('th', null, 'V114')), rows.map(([n, f]) => h('tr', null, h('td', null, n), h('td', null, f(res.V113)), h('td', null, f(res.V114))))), h('p', { class: 'lqe-muted' }, 'Mẫu số và số lượt chưa đánh giá được hiển thị; khác biệt chưa được kiểm định thống kê.'));
      const rep = L.data('regression_report');
      if (!rep?.comparison) b.append(h('div', { class: 'lqe-empty' }, 'Chưa có báo cáo so sánh từ bộ kiểm thử.'));
      else b.append(h('div', { class: 'lqe-muted' }, `Nguồn: ${rep.comparison.source} · ${rep.generatedAt} · chế độ ${rep.comparison.mode}`), h('table', { class: 'lqe-table' }, h('tr', null, h('th', null, 'Tiêu chí'), h('th', null, 'V113'), h('th', null, 'V114'), h('th', null, 'Mẫu')), rep.comparison.rows.map((r) => h('tr', null, h('td', null, r.metric), h('td', null, r.v113), h('td', null, r.v114), h('td', null, r.n)))), h('p', { class: 'lqe-muted' }, rep.comparison.note || ''));
    })();
  } });
})();

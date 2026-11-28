/* LifeQuest V114 · Automatic Session Logger, Safety Event Log, AI error reports.
 * Research records are written only during a consented Playtest session; text is stored only with text consent
 * and always with personal data removed. Safety events never contain the sensitive text itself. */
(function () {
  'use strict';
  const L = window.LQE, S = () => L.Store, Safety = L.Safety;
  const research = () => L.Research?.current?.() || null;
  const textOk = () => !!research()?.consent?.text;
  const clean = (s) => (s ? Safety.forLog(String(s)) : '');
  const Log = L.Log = {
    // One conversation turn. Always kept for the learner's own replay (if enabled); research copy only with consent.
    turn(r) {
      const sess = research(); const now = Date.now();
      const base = {
        id: L.uid('ev-'), t: now, type: 'turn', timestamp: new Date(now).toISOString(),
        anonStudentId: sess?.studentCode || L.anonId(), sessionId: sess?.id || null, studyId: sess?.studyId || '', group: sess?.group || '', gameVersion: L.VERSION, arm: r.arm || 'V114',
        aiProvider: r.source === 'claude' ? 'anthropic' : r.source === 'v113' ? 'anthropic(v113-path)' : 'offline', aiModel: r.source === 'claude' || r.source === 'v113' ? L.MODEL : 'offline-rules',
        mapId: r.mapId || '', mapKey: r.mapKey || '', npcId: r.npcId || '', taskId: r.taskId || '', questStage: r.questStage || '', difficultyLevel: r.level || '', inputMode: r.inputMode || 'typed',
        hintCount: r.hintCount || 0, retryCount: r.retryCount || 0, taskResult: r.taskResult || 'in_progress', contextReviewStatus: 'unreviewed', safetyReviewStatus: r.safetyCategories?.length ? 'pending' : 'none',
        responseLatencyMs: r.latencyMs ?? null, errorCode: r.errorCode || (r.codes || []).join(',') || '', verdict: r.verdict || '', userFeedback: '', asrFlagged: !!r.asrFlagged,
        grammarStatus: r.grammarStatus || '', errorTypes: r.errorTypes || [], intentPreserved: r.intentPreserved ?? null, correctionSource: r.correctionSource || '',
      };
      if (L.setting('storeConversations')) S().put('turns', { ...base, id: base.id, studentText: clean(r.studentText), npcReply: clean(r.npcReply), corrected: clean(r.corrected), npcName: r.npcName || '', scenarioId: r.taskId || '', explanation: r.explanation || '' });
      if (sess && sess.status === 'running' && sess.consent?.research) {
        S().put('events', { ...base, originalSentence: textOk() ? clean(r.rawText) : '', confirmedTranscript: textOk() ? clean(r.studentText) : '', aiResponse: textOk() ? clean(r.npcReply) : '', grammarCorrection: textOk() ? clean(r.corrected) : (r.corrected ? '[text not stored]' : ''), words: (r.studentText || '').split(/\s+/).filter(Boolean).length });
        L.emit('research-event', base);
      }
      return base.id;
    },
    event(type, data = {}) {
      const sess = research(); if (!sess || sess.status !== 'running' || !sess.consent?.research) return null;
      const rec = { id: L.uid('ev-'), t: Date.now(), type, sessionId: sess.id, anonStudentId: sess.studentCode, studyId: sess.studyId || '', group: sess.group || '', gameVersion: L.VERSION, arm: sess.arm || 'V114', ...data };
      S().put('events', rec); L.emit('research-event', rec); return rec.id;
    },
    safety(direction, screen, extra = {}) {
      const rec = { id: L.uid('sf-'), t: Date.now(), type: 'safety', code: 'SF-' + L.code(5), direction, level: screen.level, categories: screen.categories, version: L.VERSION, status: 'pending', sessionId: research()?.id || null, note: '', classification: '', handledBy: '', ...extra };
      S().put('reports', rec); L.emit('safety-event', rec); return rec;
    },
    report(r) {
      const rec = { id: L.uid('rp-'), t: Date.now(), type: 'ai_error', reason: r.reason, code: r.code || null, severity: r.code ? (L.Errors.info(r.code)?.severity || 2) : 2, status: 'new', sessionId: research()?.id || null, turnId: r.turnId || '', mapKey: r.mapKey || '', npcId: r.npcId || '', version: L.VERSION, model: r.source === 'claude' ? L.MODEL : 'offline', note: clean(r.note || ''), evidence: textOk() || !research() ? { studentText: clean(r.studentText), npcReply: clean(r.npcReply), corrected: clean(r.corrected) } : { stored: false }, revised: null, retest: null, reviewerNote: '' };
      S().put('reports', rec); L.emit('report', rec); return rec;
    },
    async updateReport(id, patch) { const r = await S().get('reports', id); if (!r) return null; Object.assign(r, patch, { updatedAt: Date.now() }); await S().putNow('reports', r); L.emit('report-updated', r); return r; },
  };
})();

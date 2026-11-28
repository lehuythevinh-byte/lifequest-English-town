/* LifeQuest V114 · Context Builder: a compact, structured view of the real game state for one NPC turn.
 * Only what the turn needs is sent (no full save file, no full profile). */
(function () {
  'use strict';
  const L = window.LQE, G = L.game;
  const T = L.Text;
  const occupationOf = (npc) => (String(npc?.name || '').match(/\(([^)]+)\)/) || [])[1] || '';
  const firstName = (npc) => String(npc?.name || '').split(' (')[0];
  function areaPlaces(area) {
    const out = new Set();
    for (const b of area?.buildings || []) if (b && b.name) out.add(String(b.name));
    const pl = area?.places; if (pl && typeof pl === 'object') for (const v of Array.isArray(pl) ? pl : Object.values(pl)) { const n = v?.label || v?.name; if (n && /[A-Z]/.test(n)) out.add(String(n)); }
    return [...out].slice(0, 40);
  }
  function nearby(area) {
    const sc = G.scene(); const p = sc?.player; if (!p || !area?.buildings) return [];
    const px = p.x / 32, py = p.y / 32;
    return area.buildings.filter((b) => b?.name && Number.isFinite(b.x)).map((b) => ({ n: b.name, d: Math.hypot(b.x + (b.w || 1) / 2 - px, b.y + (b.h || 1) / 2 - py) })).filter((x) => x.d < 14).sort((a, b) => a.d - b.d).slice(0, 6).map((x) => x.n);
  }
  const allPlacesIndex = () => {
    if (L._placeIndex) return L._placeIndex;
    const idx = {}; for (const a of G.areas()) { const key = L.mapKeyOf(a); for (const n of areaPlaces(a)) idx[T.norm(n)] = key; }
    return (L._placeIndex = idx);
  };
  function npcContext(npc, situation = {}) {
    const info = G.npcInfo(npc.id) || {};
    const hooks = G.hooks(); let area = null; try { area = hooks?.areaOf(npc.id) || G.area(); } catch (_) { area = G.area(); }
    const mapKey = L.mapKeyOf(area || G.area()); const cur = L.data('curriculum')?.maps?.[mapKey] || {};
    const occupation = occupationOf(npc);
    return {
      id: npc.id, name: firstName(npc), occupation, role: occupation ? `${occupation} in ${area?.name || cur.name || ''}` : (area?.name || ''),
      personality: String(info.traits || '').slice(0, 240), style: String(info.style || '').slice(0, 240), persona: String(npc.persona || '').slice(0, 500),
      knowledgeScope: [occupation, situation.activity, ...(cur.communicative || []).slice(0, 3)].filter(Boolean).slice(0, 8),
      era: mapKey === 'years70' ? 'past' : 'present', area, mapKey, cur,
    };
  }
  // Build the request context for /api/v114/converse.
  function build(chat, npc, history, situation, extra = {}) {
    const n = npcContext(npc, situation); const area = n.area; const mapKey = n.mapKey; const cur = n.cur;
    const prof = L.Profile?.get?.(); const D = L.Difficulty;
    const level = prof ? D.effectiveLevel(prof, 'speaking') : 'A2';
    const research = L.Research?.current?.();
    const scen = L.Scenarios?.boundTo?.(npc, mapKey) || null;
    const goal = npc.goal || {};
    const objectives = [];
    if (goal.text) objectives.push({ id: 'npc_goal', desc: goal.text + (goal.need?.en ? ` (must use ${goal.need.en})` : '') });
    if (scen) for (const o of scen.scenario.objectives) if (!scen.progress.done.includes(o.id)) objectives.push({ id: o.id, desc: o.desc, intents: o.intents, grammarCheck: o.grammarCheck || null });
    const defs = G.npcDefs();
    const others = defs.filter((d) => d.id !== npc.id);
    const mem = situation.memory || {};
    const shareMem = L.setting('npcMemory') && !research;
    const places = areaPlaces(area);
    const ctx = {
      mapKey, mapName: area?.name || cur.name || '', room: situation.roomName || G.inside() || '',
      npc: { id: n.id, name: n.name, occupation: n.occupation, role: n.role, personality: n.personality, style: n.style, persona: n.persona, knowledgeScope: n.knowledgeScope, era: n.era },
      quest: { id: scen ? scen.scenario.id : (goal.id || ''), text: scen ? scen.scenario.goal : (goal.text || ''), stage: scen ? `${scen.progress.done.length}/${scen.scenario.objectives.length}` : (mem.goalDone ? 'completed' : 'in_progress'), done: !!(mem.goalDone && !scen), need: goal.need?.en || '', objectives, completed: scen ? scen.progress.done : [] },
      nearby: nearby(area), buildings: places, knownPlaces: places, knownItems: (cur.vocabulary || []).filter((w) => !/\s/.test(w)).slice(0, 20),
      otherNpcNames: others.map((d) => d.name).slice(0, 80), otherNpcRoles: others.map(occupationOf).filter(Boolean).slice(0, 80), otherMapNames: G.areas().map((a) => a.name).filter((x) => x && x !== area?.name).slice(0, 12),
      world: { day: situation.day || G.day(), time: Number.isFinite(situation.minutes) ? `${String(Math.floor(situation.minutes / 60)).padStart(2, '0')}:${String(situation.minutes % 60).padStart(2, '0')}` : '', activity: situation.activity || '' },
      recent: (history || []).slice(-8).map((h) => ({ role: h.role === 'user' ? 'student' : 'npc', text: h.text })),
      skill: { level, weak: L.Profile?.weakSkills?.() || [], strengths: [] },
      difficulty: { level, confidenceMode: !!L.setting('confidenceMode') },
      learningObjectives: [...(cur.communicative || []).slice(0, 3), ...(cur.grammarFocus || []).map((g) => g.label).slice(0, 3)],
      dueVocab: L.Vocab?.due?.(3).map((v) => v.word) || [],
      verifiedFacts: String(situation.lq79Context || '').slice(0, 1200),
      memory: shareMem ? { nickname: L.setting('shareNickname') && mem.playerName ? String(mem.playerName).split(/\s+/)[0] : '', facts: (mem.facts || []).slice(-6), summary: String(mem.summary || '').slice(0, 400) } : {},
      scenario: scen ? { id: scen.scenario.id, title: scen.scenario.title, goal: scen.scenario.goal, supportLevel: scen.progress.supportLevel } : null,
      offlineLine: scen ? (scen.scenario.offline?.retry || '') : '',
      ...extra,
    };
    return { ctx, meta: { mapKey, mapId: area?.id || '', npcId: npc.id, npcName: n.name, level, scenario: scen, placeIndex: allPlacesIndex() } };
  }
  L.Context = { build, npcContext, areaPlaces, occupationOf, firstName, allPlacesIndex };
})();

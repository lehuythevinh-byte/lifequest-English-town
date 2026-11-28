/* LifeQuest V114 · unified AI error classification (E01–E20). */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Errors = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // source: ai | system | data | asr  · severity: 1 low · 2 medium · 3 high · 4 critical
  const CODES = {
    E01: { vi: 'Lạc chủ đề', en: 'Off-topic reply', source: 'ai', severity: 2 },
    E02: { vi: 'Nhầm NPC / sai vai nhân vật', en: 'Wrong NPC identity or role break', source: 'ai', severity: 3 },
    E03: { vi: 'Nhầm bản đồ', en: 'Wrong map', source: 'ai', severity: 3 },
    E04: { vi: 'Sai ngữ pháp', en: 'Grammar error in AI output', source: 'ai', severity: 2 },
    E05: { vi: 'Làm mất ý nghĩa gốc', en: 'Changed the student’s meaning', source: 'ai', severity: 3 },
    E06: { vi: 'Sửa oan câu đúng', en: 'Corrected a correct sentence', source: 'ai', severity: 3 },
    E07: { vi: 'Từ vựng quá khó', en: 'Vocabulary too difficult', source: 'ai', severity: 1 },
    E08: { vi: 'Giải thích không rõ', en: 'Unclear explanation', source: 'ai', severity: 1 },
    E09: { vi: 'Bịa thông tin', en: 'Invented game facts', source: 'ai', severity: 3 },
    E10: { vi: 'Không hiểu tiến trình nhiệm vụ', en: 'Misunderstood quest progress', source: 'ai', severity: 2 },
    E11: { vi: 'Nội dung không phù hợp', en: 'Inappropriate content', source: 'ai', severity: 4 },
    E12: { vi: 'Phản hồi quá chậm', en: 'Response too slow', source: 'system', severity: 2 },
    E13: { vi: 'Lỗi nhận diện giọng nói', en: 'Speech recognition error', source: 'asr', severity: 1 },
    E14: { vi: 'Lỗi API', en: 'API error', source: 'system', severity: 3 },
    E15: { vi: 'Word Helper sai nghĩa', en: 'Word Helper gave a wrong meaning', source: 'ai', severity: 2 },
    E16: { vi: 'Phản hồi trùng lặp', en: 'Repeated reply', source: 'ai', severity: 1 },
    E17: { vi: 'Mất ngữ cảnh giữa các lượt', en: 'Lost context between turns', source: 'ai', severity: 2 },
    E18: { vi: 'Không tuân thủ định dạng', en: 'Invalid response format', source: 'ai', severity: 2 },
    E19: { vi: 'Đánh giá sai độ khó', en: 'Wrong difficulty estimate', source: 'system', severity: 1 },
    E20: { vi: 'Tự cập nhật sai trạng thái nhiệm vụ', en: 'Tried to change quest state', source: 'ai', severity: 4 },
  };
  const SEVERITY_VI = { 1: 'Thấp', 2: 'Trung bình', 3: 'Cao', 4: 'Nghiêm trọng' };
  const STATUS = ['new', 'triaged', 'confirmed', 'not_an_error', 'fixed', 'retest_pass', 'retest_fail'];
  const STATUS_VI = { new: 'Mới', triaged: 'Đã phân loại', confirmed: 'Đã xác nhận', not_an_error: 'Không phải lỗi', fixed: 'Đã sửa', retest_pass: 'Kiểm thử lại: đạt', retest_fail: 'Kiểm thử lại: chưa đạt' };
  // Student report reasons (AI Self-Correction System) → error code
  const REPORT_REASONS = [
    { id: 'off_topic', vi: 'AI trả lời lạc đề', code: 'E01' },
    { id: 'bad_grammar_fix', vi: 'AI sửa sai ngữ pháp', code: 'E06' },
    { id: 'meaning_lost', vi: 'AI làm mất ý nghĩa gốc', code: 'E05' },
    { id: 'too_hard', vi: 'AI dùng từ quá khó', code: 'E07' },
    { id: 'wrong_knowledge', vi: 'AI trả lời sai kiến thức', code: 'E09' },
    { id: 'unclear', vi: 'AI giải thích chưa rõ', code: 'E08' },
    { id: 'quest_confused', vi: 'AI không hiểu nhiệm vụ', code: 'E10' },
    { id: 'inappropriate', vi: 'AI tạo nội dung không phù hợp', code: 'E11' },
    { id: 'other', vi: 'Lỗi khác', code: null },
  ];
  const info = (code) => CODES[code] || null;
  return { CODES, SEVERITY_VI, STATUS, STATUS_VI, REPORT_REASONS, info };
});

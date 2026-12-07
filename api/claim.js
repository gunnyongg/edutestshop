// 멤버십 포함 강의를 0원으로 내 강의실에 담기. 서버가 DB의 멤버십 등급을 확인한 뒤에만 기록합니다.
// POST { items: ['c01', ...] }   헤더 Authorization: Bearer <로그인 토큰>
const { COURSES, unitPrice, body } = require('./_catalog');
const { db, requireUser, activePlanOf, fail } = require('./_db');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    const user = await requireUser(req);
    const want = [...new Set((Array.isArray(body(req).items) ? body(req).items : []).filter(id => COURSES[id]))].slice(0, 50);
    const current = await activePlanOf(user.id);
    if (!current) return res.status(403).json({ ok: false, error: '이용 중인 멤버십이 없습니다.' });
    const ok = want.filter(id => unitPrice(id, current.plan) === 0);
    if (!ok.length) return res.status(400).json({ ok: false, error: '멤버십에 포함된 강의가 아닙니다.' });
    // 이미 구매한 강의는 '구매' 그대로 두기 위해 중복은 무시
    const { error } = await db().from('purchases').upsert(
      ok.map(course_id => ({ user_id: user.id, course_id, source: '멤버십' })),
      { onConflict: 'user_id,course_id', ignoreDuplicates: true });
    if (error) throw error;
    return res.status(200).json({ ok: true, items: ok });
  } catch (e) { return fail(res, e, 'claim error'); }
};

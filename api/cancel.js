// 멤버십 해지: 로그인한 본인의 구독만 취소합니다. (구독 번호는 브라우저가 아니라 DB에서 찾음)
// POST   헤더 Authorization: Bearer <로그인 토큰>
const { stripe } = require('./_catalog');
const { db, requireUser, fail } = require('./_db');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    const user = await requireUser(req);
    const { data: m, error } = await db().from('memberships').select('stripe_subscription,status').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (!m || !['active', 'trialing', 'past_due'].includes(m.status)) return res.status(400).json({ ok: false, error: '이용 중인 멤버십이 없습니다.' });
    if (m.stripe_subscription) {
      try { await stripe().subscriptions.cancel(m.stripe_subscription); }
      catch (e) { if (!/No such subscription|canceled/i.test(e.message || '')) throw e; }
    }
    const { error: e2 } = await db().from('memberships').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('user_id', user.id);
    if (e2) throw e2;
    return res.status(200).json({ ok: true });
  } catch (e) { return fail(res, e, 'cancel error'); }
};

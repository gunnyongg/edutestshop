// 회원 탈퇴: 진행 중인 멤버십 구독을 취소하고, 로그인 계정을 삭제합니다.
// 계정이 삭제되면 구매·멤버십·진도 기록이 DB에서 함께 삭제됩니다(on delete cascade).
// 결제 기록은 Stripe에만 남습니다(거래 기록 보관 의무).
// POST { confirm: '탈퇴' }   헤더 Authorization: Bearer <로그인 토큰>
const { stripe, body } = require('./_catalog');
const { db, requireUser, fail } = require('./_db');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  try {
    const user = await requireUser(req);
    if (body(req).confirm !== '탈퇴') return res.status(400).json({ ok: false, error: '확인 문구가 맞지 않습니다.' });
    const { data: m } = await db().from('memberships').select('stripe_subscription,status').eq('user_id', user.id).maybeSingle();
    if (m && m.stripe_subscription && ['active', 'trialing', 'past_due'].includes(m.status)) {
      try { await stripe().subscriptions.cancel(m.stripe_subscription); }
      catch (e) { if (!/No such subscription|canceled/i.test(e.message || '')) throw e; }
    }
    const { error } = await db().auth.admin.deleteUser(user.id);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (e) { return fail(res, e, 'delete-account error'); }
};

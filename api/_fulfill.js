// 결제 지급: 결제 완료된 Stripe Checkout 세션을 DB에 반영합니다.
// /api/verify(결제 직후 복귀)와 /api/stripe-webhook(Stripe가 서버로 알림) 양쪽에서 호출되며,
// 몇 번을 불러도 결과가 같도록(멱등) 만들었습니다.
const { COURSES, PLANS, stripe } = require('./_catalog');
const { db } = require('./_db');

const idOf = x => (typeof x === 'string' ? x : x && x.id) || null;
const orderNo = sessionId => 'ED' + String(sessionId).slice(-10).toUpperCase();
const isPaid = s => s && s.status === 'complete' && ['paid', 'no_payment_required'].includes(s.payment_status);

async function fulfill(s) {
  if (!isPaid(s)) return { ok: false, reason: 'unpaid' };
  const m = s.metadata || {};
  const userId = s.client_reference_id || m.user_id;
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, reason: 'no-user' };
  const no = orderNo(s.id);

  if (m.type === 'plan') {
    if (!PLANS[m.plan]) return { ok: false, reason: 'bad-plan' };
    const subId = idOf(s.subscription);
    const { data: prev } = await db().from('memberships').select('stripe_subscription,status').eq('user_id', userId).maybeSingle();
    const { error } = await db().from('memberships').upsert(
      { user_id: userId, plan: m.plan, status: 'active', stripe_subscription: subId, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' });
    if (error) throw error;
    // 등급 변경: 이전 구독은 취소해 이중 청구를 막음
    if (prev && prev.stripe_subscription && prev.stripe_subscription !== subId && ['active', 'trialing', 'past_due'].includes(prev.status)) {
      try { await stripe().subscriptions.cancel(prev.stripe_subscription); }
      catch (e) { console.error('old subscription cancel error', e && e.message); }
    }
    return { ok: true, type: 'plan', plan: m.plan, items: [], no, userId };
  }

  const items = String(m.items || '').split(',').filter(id => COURSES[id]);
  if (items.length) {
    const rows = items.map(course_id => ({ user_id: userId, course_id, source: '구매', order_no: no }));
    // 이미 멤버십으로 담았던 강의를 구매하면 '구매'로 바꿔 둠(멤버십 해지 후에도 유지)
    const { error } = await db().from('purchases').upsert(rows, { onConflict: 'user_id,course_id' });
    if (error) throw error;
  }
  return { ok: true, type: 'courses', plan: null, items, no, userId };
}

module.exports = { fulfill, isPaid, orderNo, idOf };

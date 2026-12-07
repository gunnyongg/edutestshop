// 결제 시작: 로그인한 회원만. 서버 가격표와 DB의 멤버십 상태로 금액을 계산해 Stripe Checkout 페이지를 만듭니다.
// POST { items: ['c01',...] } 또는 { plan: 'pro' }   헤더 Authorization: Bearer <로그인 토큰>
// 이메일은 로그인 계정의 것을 쓰며, 이름·연락처는 받지 않습니다(최소 수집).
const { COURSES, PLANS, unitPrice, stripe, body, origin } = require('./_catalog');
const { db, requireUser, activePlanOf, fail } = require('./_db');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST만 허용됩니다.' });
  try {
    const user = await requireUser(req);
    const b = body(req);
    const base = origin(req);
    const common = {
      customer_email: user.email,
      client_reference_id: user.id,
      locale: 'ko',
      success_url: `${base}/?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?canceled=1`,
    };
    const current = await activePlanOf(user.id);

    // 1) 멤버십 정기결제
    if (b.plan) {
      const P = PLANS[b.plan];
      if (!P) return res.status(400).json({ ok: false, error: '없는 멤버십입니다.' });
      if (current && current.plan === b.plan) return res.status(409).json({ ok: false, error: '이미 이용 중인 멤버십입니다.' });
      const s = await stripe().checkout.sessions.create({
        ...common,
        mode: 'subscription',
        line_items: [{
          quantity: 1,
          price_data: { currency: 'krw', unit_amount: P.p, recurring: { interval: 'month' }, product_data: { name: `배움상점 ${P.name} 멤버십` } },
        }],
        subscription_data: { metadata: { plan: b.plan, user_id: user.id } },
        metadata: { type: 'plan', plan: b.plan, user_id: user.id },
      });
      return res.status(200).json({ ok: true, url: s.url });
    }

    // 2) 강의 단건 결제 — 이미 가진 강의와 멤버십 포함(0원) 강의는 제외
    const want = [...new Set((Array.isArray(b.items) ? b.items : []).filter(id => COURSES[id]))].slice(0, 20);
    if (!want.length) return res.status(400).json({ ok: false, error: '결제할 강의가 없습니다.' });
    const { data: owned, error } = await db().from('purchases').select('course_id').eq('user_id', user.id).in('course_id', want);
    if (error) throw error;
    const have = new Set((owned || []).map(r => r.course_id));
    const planKey = current ? current.plan : null;
    const paid = want.filter(id => !have.has(id) && unitPrice(id, planKey) > 0);
    if (!paid.length) return res.status(400).json({ ok: false, error: '결제할 금액이 없습니다. 이미 가진 강의이거나 멤버십 포함 강의입니다.' });

    const s = await stripe().checkout.sessions.create({
      ...common,
      mode: 'payment',
      line_items: paid.map(id => ({
        quantity: 1,
        price_data: { currency: 'krw', unit_amount: unitPrice(id, planKey), product_data: { name: COURSES[id].t } },
      })),
      payment_intent_data: { metadata: { items: paid.join(','), user_id: user.id } },
      metadata: { type: 'courses', items: paid.join(','), plan: planKey || '', user_id: user.id },
    });
    return res.status(200).json({ ok: true, url: s.url });
  } catch (e) { return fail(res, e, 'checkout error'); }
};

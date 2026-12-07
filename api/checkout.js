// 결제 시작: Stripe Checkout 결제 페이지를 만들고 그 주소를 돌려줍니다.
// POST { items: ['c01',...] } 또는 { plan: 'pro' }, 공통 { name, email, subscription }
const { COURSES, PLANS, unitPrice, stripe, activePlan, body, origin } = require('./_catalog');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST만 허용됩니다.' });
  try {
    const b = body(req);
    const email = String(b.email || '').trim().slice(0, 120);
    const name = String(b.name || '').trim().slice(0, 40);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: '이메일을 확인해 주세요.' });
    const base = origin(req);
    const common = {
      customer_email: email,
      locale: 'ko',
      success_url: `${base}/?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?canceled=1`,
    };

    // 1) 멤버십 정기결제
    if (b.plan) {
      const P = PLANS[b.plan];
      if (!P) return res.status(400).json({ ok: false, error: '없는 멤버십입니다.' });
      const s = await stripe().checkout.sessions.create({
        ...common,
        mode: 'subscription',
        line_items: [{
          quantity: 1,
          price_data: { currency: 'krw', unit_amount: P.p, recurring: { interval: 'month' }, product_data: { name: `배움상점 ${P.name} 멤버십` } },
        }],
        subscription_data: { metadata: { plan: b.plan, name } },
        metadata: { type: 'plan', plan: b.plan, name },
      });
      return res.status(200).json({ ok: true, url: s.url });
    }

    // 2) 강의 단건 결제 — 멤버십 할인은 Stripe에서 구독이 확인될 때만 적용
    const ids = [...new Set((Array.isArray(b.items) ? b.items : []).filter(id => COURSES[id]))].slice(0, 20);
    if (!ids.length) return res.status(400).json({ ok: false, error: '결제할 강의가 없습니다.' });
    const planKey = await activePlan(b.subscription);
    const paid = ids.filter(id => unitPrice(id, planKey) > 0);
    if (!paid.length) return res.status(400).json({ ok: false, error: '결제할 금액이 없습니다. 멤버십 포함 강의는 0원으로 담으세요.' });

    const s = await stripe().checkout.sessions.create({
      ...common,
      mode: 'payment',
      line_items: paid.map(id => ({
        quantity: 1,
        price_data: { currency: 'krw', unit_amount: unitPrice(id, planKey), product_data: { name: COURSES[id].t } },
      })),
      payment_intent_data: { metadata: { items: paid.join(','), name } },
      metadata: { type: 'courses', items: paid.join(','), plan: planKey || '', name },
    });
    return res.status(200).json({ ok: true, url: s.url });
  } catch (e) {
    console.error('checkout error', e && e.message);
    return res.status(e.status || 502).json({ ok: false, error: e.status ? e.message : '결제 페이지를 만들지 못했습니다.' });
  }
};

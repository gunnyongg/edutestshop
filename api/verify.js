// 결제 확인: Stripe 결제 페이지에서 돌아오면 세션을 조회해 실제로 결제됐는지 확인합니다.
// GET /api/verify?session_id=cs_...
const { stripe } = require('./_catalog');

module.exports = async (req, res) => {
  const id = String((req.query && req.query.session_id) || '');
  if (!/^cs_/.test(id)) return res.status(400).json({ ok: false, error: '잘못된 결제 번호입니다.' });
  try {
    const s = await stripe().checkout.sessions.retrieve(id);
    if (s.status !== 'complete' || !['paid', 'no_payment_required'].includes(s.payment_status))
      return res.status(402).json({ ok: false, error: '결제가 완료되지 않았습니다.' });
    const m = s.metadata || {};
    return res.status(200).json({
      ok: true,
      type: m.type,
      items: m.items ? m.items.split(',') : [],
      plan: m.plan || null,
      subscription: typeof s.subscription === 'string' ? s.subscription : s.subscription && s.subscription.id,
      email: s.customer_details && s.customer_details.email || s.customer_email,
      name: m.name || '',
      amount: s.amount_total,
      no: 'ED' + id.slice(-10).toUpperCase(),
    });
  } catch (e) {
    console.error('verify error', e && e.message);
    return res.status(e.status || 502).json({ ok: false, error: '결제 확인에 실패했습니다.' });
  }
};

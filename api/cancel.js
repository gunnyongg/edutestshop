// 멤버십 해지: Stripe 구독을 취소합니다. POST { subscription: 'sub_...' }
const { stripe, body } = require('./_catalog');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const sub = String(body(req).subscription || '');
  if (!/^sub_/.test(sub)) return res.status(400).json({ ok: false, error: '구독 정보가 없습니다.' });
  try {
    await stripe().subscriptions.cancel(sub);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('cancel error', e && e.message);
    return res.status(502).json({ ok: false, error: '해지 처리에 실패했습니다.' });
  }
};

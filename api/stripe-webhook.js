// Stripe 웹훅: 결제 완료·구독 변경을 Stripe가 서버로 직접 알려 줍니다.
// 결제 후 사이트로 돌아오기 전에 창을 닫아도 강의·멤버십이 지급되고, 구독 해지·결제 실패도 DB에 반영됩니다.
// 서명(STRIPE_WEBHOOK_SECRET)을 검증해 가짜 요청은 거부합니다.
const { stripe } = require('./_catalog');
const { db } = require('./_db');
const { fulfill } = require('./_fulfill');
const { sendReceipt } = require('./_receipt');

function rawBody(req) {
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret) return res.status(503).json({ error: 'webhook not configured' });

  let event;
  try {
    const buf = await rawBody(req);
    event = stripe().webhooks.constructEvent(buf, req.headers['stripe-signature'], secret);
  } catch (e) {
    console.error('webhook signature error', e && e.message);
    return res.status(400).json({ error: 'bad signature' });
  }

  try {
    const o = event.data.object;
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const s = await stripe().checkout.sessions.retrieve(o.id, { expand: ['line_items', 'payment_intent', 'subscription'] });
      const f = await fulfill(s);
      if (f.ok) {
        await sendReceipt(s, { type: f.type, items: f.items, plan: f.plan, no: f.no, name: '', amount: s.amount_total,
          email: (s.customer_details && s.customer_details.email) || s.customer_email });
      } else console.error('webhook fulfill skipped', f.reason, o.id);
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const status = event.type === 'customer.subscription.deleted' ? 'canceled' : o.status;
      const { error } = await db().from('memberships').update({ status, updated_at: new Date().toISOString() }).eq('stripe_subscription', o.id);
      if (error) throw error;
    }
    return res.status(200).json({ received: true });
  } catch (e) {
    console.error('webhook handling error', event.type, e && e.message);
    return res.status(500).json({ error: 'handling failed' }); // Stripe가 나중에 다시 보냄
  }
}

module.exports = handler;
module.exports.config = { api: { bodyParser: false } };

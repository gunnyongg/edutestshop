// 결제 확인: Stripe 결제 페이지에서 돌아오면 로그인한 본인의 결제인지 확인하고 DB에 지급합니다.
// (웹훅이 먼저 지급했더라도 다시 지급해도 결과가 같음) 결제 완료 안내 메일은 한 번만 보냅니다.
// GET /api/verify?session_id=cs_...   헤더 Authorization: Bearer <로그인 토큰>
const { stripe } = require('./_catalog');
const { requireUser, fail } = require('./_db');
const { fulfill, isPaid, idOf } = require('./_fulfill');
const { sendReceipt } = require('./_receipt');

module.exports = async (req, res) => {
  const id = String((req.query && req.query.session_id) || '');
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return res.status(400).json({ ok: false, error: '잘못된 결제 번호입니다.' });
  try {
    const user = await requireUser(req);
    const s = await stripe().checkout.sessions.retrieve(id, { expand: ['line_items', 'payment_intent', 'subscription'] });
    // 다른 사람의 결제 번호로 강의를 받아 가는 것을 막음
    if ((s.client_reference_id || (s.metadata || {}).user_id) !== user.id)
      return res.status(403).json({ ok: false, error: '이 계정의 결제가 아닙니다.' });
    if (!isPaid(s)) return res.status(402).json({ ok: false, error: '결제가 완료되지 않았습니다.' });

    const f = await fulfill(s);
    if (!f.ok) throw new Error('fulfill ' + f.reason);
    const r = {
      ok: true, type: f.type, items: f.items, plan: f.plan, no: f.no,
      subscription: idOf(s.subscription),
      email: (s.customer_details && s.customer_details.email) || s.customer_email || user.email,
      name: '',
      amount: s.amount_total,
    };
    r.receiptSent = await sendReceipt(s, r);
    delete r.subscription;
    return res.status(200).json(r);
  } catch (e) { return fail(res, e, 'verify error'); }
};

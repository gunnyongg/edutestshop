// 결제 완료 안내 메일 (Resend). /api/verify와 /api/stripe-webhook이 함께 씀.
// 중복 발송 방지: Resend 중복 방지 키 + Stripe 객체 metadata.receipt_sent 표시
const { COURSES, PLANS, stripe } = require('./_catalog');
const { SITE, FROM, REPLY_TO, esc, clean, won, frame, table, button, send } = require('./_mail');

const SHOP = 'https://www.kunner.shop';
const idOf = x => (typeof x === 'string' ? x : x && x.id) || null;
const objOf = x => (x && typeof x === 'object' ? x : null);
const kst = sec => new Date(sec * 1000).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// 중복 발송 방지용 표시를 둘 Stripe 객체: 강의 결제는 PaymentIntent, 멤버십은 Subscription
async function markTarget(s, type) {
  if (type === 'plan') {
    const id = idOf(s.subscription);
    if (!id) return null;
    const obj = objOf(s.subscription) || await stripe().subscriptions.retrieve(id);
    return { kind: 'subscriptions', id, obj };
  }
  const id = idOf(s.payment_intent);
  if (!id) return null;
  const obj = objOf(s.payment_intent) || await stripe().paymentIntents.retrieve(id);
  return { kind: 'paymentIntents', id, obj };
}

function buildReceipt(s, r, paidAt) {
  const live = !!s.livemode;
  const lines = (s.line_items && s.line_items.data) || [];
  let rows, textRows, go, goLabel;

  if (r.type === 'plan') {
    const P = PLANS[r.plan] || {};
    const monthly = lines[0] ? lines[0].amount_total : P.p;
    const label = `${P.name || ''} 멤버십`.trim();
    rows = [[label, `월 ${won(monthly)}`, '매월 자동 결제, 언제든 해지 가능']];
    textRows = [`- ${label}: 월 ${won(monthly)} (매월 자동 결제, 언제든 해지 가능)`];
    go = `${SHOP}/#courses`; goLabel = '포함 강의 보러 가기';
  } else {
    // 세션을 만들 때 metadata.items와 line_items를 같은 순서로 넣었음
    const n = Math.max(lines.length, r.items.length);
    rows = [];
    for (let i = 0; i < n; i++) {
      const c = COURSES[r.items[i]];
      const li = lines[i];
      const title = c ? c.t : (li && li.description) || '강의';
      const amt = li ? li.amount_total : null;
      rows.push([title, amt == null ? '-' : won(amt), '']);
    }
    textRows = rows.map(x => `- ${x[0]}: ${x[1]}`);
    go = `${SHOP}/#my`; goLabel = '내 강의실 바로가기';
  }

  const who = r.name ? `${r.name}님` : '고객님';
  const when = kst(paidAt);
  const testBand = live ? '' : `<div style="margin:0 0 16px;padding:10px 14px;background:#fff4e5;border:1px solid #ffc58a;border-radius:8px;color:#9a3b00;font-weight:700;font-size:13px">테스트 결제입니다. 실제 금액은 청구되지 않았습니다.</div>`;
  const itemTable = `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:12px">
<tr><th style="text-align:left;padding:6px 8px;background:#f6f5f2;border:1px solid #e6e6e3">구매 항목</th><th style="text-align:right;padding:6px 8px;background:#f6f5f2;border:1px solid #e6e6e3;width:120px">금액</th></tr>
${rows.map(x => `<tr><td style="padding:6px 8px;border:1px solid #e6e6e3">${esc(x[0])}${x[2] ? `<br><span style="font-size:12px;color:#62646a">${esc(x[2])}</span>` : ''}</td><td style="text-align:right;padding:6px 8px;border:1px solid #e6e6e3">${esc(x[1])}</td></tr>`).join('')}
<tr><td style="padding:8px;border:1px solid #e6e6e3;font-weight:700">총 결제 금액</td><td style="text-align:right;padding:8px;border:1px solid #e6e6e3;font-weight:700;color:#ff5b1f">${esc(won(r.amount))}</td></tr></table>`;

  const html = frame('결제 완료 안내', `${testBand}<p><b>${esc(who)}</b>, 결제가 완료되었습니다. 이용해 주셔서 감사합니다.</p>
${table([['이름', r.name], ['주문번호', r.no], ['결제 일시', when]])}
${itemTable}
<div style="margin:20px 0">${button(go, goLabel)}</div>
<p style="font-size:13px;color:#62646a">이 메일은 발신 전용 주소에서 보냈습니다. 결제·환불 문의는 <a href="mailto:${esc(REPLY_TO)}">${esc(REPLY_TO)}</a>로 보내 주시거나 사이트의 문의하기를 이용해 주세요. 주문번호 ${esc(r.no)}를 함께 적어 주시면 빠르게 확인합니다.</p>`);

  const text = [
    live ? '' : '[테스트 결제입니다. 실제 금액은 청구되지 않았습니다.]\n',
    `${who}, 결제가 완료되었습니다.`,
    '',
    `이름: ${r.name || '-'}`,
    `주문번호: ${r.no}`,
    `결제 일시: ${when}`,
    '',
    '구매 항목',
    ...textRows,
    '',
    `총 결제 금액: ${won(r.amount)}`,
    '',
    `${goLabel}: ${go}`,
    '',
    `문의: ${REPLY_TO} (주문번호 ${r.no} 포함)`,
    `${SITE} 드림`,
  ].join('\n').replace(/^\n/, '');

  return {
    from: FROM,
    to: [clean(r.email, 120)],
    replyTo: REPLY_TO,
    subject: clean(`[${SITE}] 결제가 완료되었습니다 (주문번호 ${r.no})`, 120),
    html,
    text,
  };
}

// 실패해도 예외를 밖으로 내지 않고 true/false만 돌려줌
async function sendReceipt(s, r) {
  try {
    if (!r.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return false;
    let target = null;
    try { target = await markTarget(s, r.type); } catch (e) { console.error('receipt mark lookup error', e && e.message); }
    if (target && target.obj && target.obj.metadata && target.obj.metadata.receipt_sent === '1') return true; // 이미 보냄

    const paidAt = (target && target.obj && (target.obj.start_date || target.obj.created)) || s.created || Math.floor(Date.now() / 1000);
    await send(buildReceipt(s, r, paidAt), `order-${s.id}`);

    if (target) {
      try { await stripe()[target.kind].update(target.id, { metadata: { receipt_sent: '1' } }); }
      catch (e) { console.error('receipt mark update error', e && e.message); }
    }
    return true;
  } catch (e) {
    console.error('receipt mail error', e && e.message);
    return false;
  }
}

module.exports = { sendReceipt };

// 고객 문의 접수 API (Vercel 서버 함수)
// 1) 운영자(INQUIRY_TO)에게 문의 메일 발송 — 답장 주소는 고객 이메일
// 2) 고객에게 접수 확인 메일 발송
// 메일 발송: Resend (https://resend.com)
// 필요한 환경 변수: RESEND_API_KEY, (선택) MAIL_FROM, INQUIRY_TO, SITE_NAME
const { Resend } = require('resend');

const SITE = process.env.SITE_NAME || '배움상점';
const TO = process.env.INQUIRY_TO || 'kunnerkim@gmail.com';
// 보내는 주소. kunner.shop 도메인을 Resend에서 인증하기 전에는 onboarding@resend.dev만 쓸 수 있고,
// 이 주소로는 Resend 가입 이메일로만 보낼 수 있습니다(고객 접수 확인 메일은 도메인 인증 후 발송됨).
const FROM_ADDR = process.env.MAIL_FROM || 'onboarding@resend.dev';
const TYPES = ['수강·강의 내용', '결제·환불', '멤버십', '계정·로그인', '단체·기업 수강', '기타'];

const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s, n) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n); // 헤더 주입 방지
const nl2br = s => esc(s).replace(/\n/g, '<br>');

function inquiryNo() {
  const d = new Date(Date.now() + 9 * 3600e3); // 한국 시간
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  return 'Q' + ymd + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function frame(title, inner) {
  return `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:560px;margin:0 auto;color:#141414;line-height:1.6">
<div style="background:#ff5b1f;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;font-weight:700">${esc(SITE)} · ${esc(title)}</div>
<div style="border:1px solid #e6e6e3;border-top:0;padding:20px;border-radius:0 0 10px 10px">${inner}</div></div>`;
}

function table(rows) {
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows
    .filter(r => r[1])
    .map(r => `<tr><th style="text-align:left;width:96px;padding:6px 8px;background:#f6f5f2;border:1px solid #e6e6e3;font-weight:600">${esc(r[0])}</th><td style="padding:6px 8px;border:1px solid #e6e6e3">${r[2] ? r[1] : esc(r[1])}</td></tr>`)
    .join('')}</table>`;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST만 허용됩니다.' });
  if (!process.env.RESEND_API_KEY)
    return res.status(500).json({ ok: false, error: '메일 설정(RESEND_API_KEY)이 없습니다.' });

  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }

  // 스팸 봇용 숨김 필드: 사람이면 비어 있음
  if (b.website) return res.status(200).json({ ok: true, no: inquiryNo() });

  const d = {
    name: clean(b.name, 40),
    email: clean(b.email, 120),
    phone: clean(b.phone, 20),
    type: TYPES.includes(b.type) ? b.type : '기타',
    course: clean(b.courseTitle, 80),
    subject: clean(b.subject, 60),
    message: String(b.message || '').trim().slice(0, 1000),
  };
  if (!d.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || !d.subject || d.message.length < 10 || !b.agree)
    return res.status(400).json({ ok: false, error: '입력값을 다시 확인해 주세요.' });

  const no = inquiryNo();
  const when = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  const replySubject = `Re: [${SITE} 문의 ${no}] ${d.subject}`;
  const quoted = `\n\n\n--- ${when} ${d.name}님의 문의 ---\n${d.message}`;
  const replyLink = `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(`${d.name}님, 안녕하세요. ${SITE}입니다.\n\n` + quoted)}`;

  const resend = new Resend(process.env.RESEND_API_KEY);
  const send = async (msg, key) => {
    const { data, error } = await resend.emails.send(msg, { idempotencyKey: key });
    if (error) throw new Error(error.name + ': ' + error.message);
    return data;
  };
  const from = `${SITE} <${FROM_ADDR}>`;

  const info = table([
    ['접수번호', no], ['접수 시각', when], ['이름', d.name],
    ['이메일', `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>`, true],
    ['연락처', d.phone], ['문의 유형', d.type], ['관련 강의', d.course], ['제목', d.subject],
  ]);

  // 1) 운영자에게 — 실패하면 접수 실패로 처리
  try {
    await send({
      from: `${SITE} 문의 - ${d.name.replace(/[<>"]/g, '')} <${FROM_ADDR}>`,
      to: [TO],
      replyTo: d.email,
      subject: `[${SITE} 문의 ${no}] ${d.type} · ${d.subject}`,
      text: `새 고객 문의\n\n접수번호: ${no}\n접수 시각: ${when}\n이름: ${d.name}\n이메일: ${d.email}\n연락처: ${d.phone || '-'}\n유형: ${d.type}\n관련 강의: ${d.course || '-'}\n제목: ${d.subject}\n\n${d.message}\n\n고객에게 답장: ${d.email}`,
      html: frame('새 고객 문의', `${info}
<div style="margin:16px 0;padding:14px;background:#f6f5f2;border-radius:8px;white-space:normal">${nl2br(d.message)}</div>
<a href="${esc(replyLink)}" style="display:inline-block;background:#141414;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">고객에게 답장하기</a>
<p style="font-size:12px;color:#62646a;margin-top:12px">Gmail에서 '답장'을 누르거나 이 버튼을 누르면 고객(${esc(d.email)})에게 답장이 갑니다.</p>`),
    }, `admin-${no}`);
  } catch (e) {
    console.error('inquiry admin mail error', e && e.message);
    return res.status(502).json({ ok: false, error: '메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.' });
  }

  // 2) 고객에게 접수 확인 — 실패해도 문의 자체는 접수된 것으로 처리
  let confirmSent = true;
  try {
    await send({
      from,
      to: [d.email],
      replyTo: TO,
      subject: `[${SITE}] 문의가 접수되었습니다 (${no})`,
      text: `${d.name}님, 문의가 접수되었습니다.\n\n접수번호: ${no}\n제목: ${d.subject}\n\n영업일 기준 1일 안에 이 주소로 답변드리겠습니다.\n추가로 전할 내용이 있으면 이 메일에 답장해 주세요.\n\n--- 문의 내용 ---\n${d.message}\n\n${SITE} 고객센터 ${TO}`,
      html: frame('문의 접수 안내', `<p><b>${esc(d.name)}</b>님, 문의가 접수되었습니다.<br>영업일 기준 1일 안에 이 주소로 답변드리겠습니다.</p>
${table([['접수번호', no], ['문의 유형', d.type], ['관련 강의', d.course], ['제목', d.subject]])}
<div style="margin:16px 0;padding:14px;background:#f6f5f2;border-radius:8px">${nl2br(d.message)}</div>
<p style="font-size:13px;color:#62646a">추가로 전할 내용이 있으면 이 메일에 그대로 답장해 주세요.<br>${esc(SITE)} 고객센터 · ${esc(TO)}</p>`),
    }, `confirm-${no}`);
  } catch (e) {
    confirmSent = false;
    console.error('inquiry confirm mail error', e && e.message);
  }

  return res.status(200).json({ ok: true, no, confirmSent });
};

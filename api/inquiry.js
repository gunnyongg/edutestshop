// 고객 문의 접수 API (Vercel 서버 함수)
// 1) 운영자(COMPLAINT_TO)에게 문의 메일 발송 — 답장 주소는 고객 이메일
// 2) 고객에게 접수 확인 메일 발송
// 메일 발송: Resend (https://resend.com)
// 환경 변수와 메일 틀·발송 헬퍼는 api/_mail.js에 있습니다.
const { SITE, TO, REPLY_TO, FROM_ADDR, FROM, TEST_FROM, esc, clean, nl2br, frame, table, send } = require('./_mail');

const TYPES = ['수강·강의 내용', '결제·환불', '멤버십', '계정·로그인', '단체·기업 수강', '기타'];

function inquiryNo() {
  const d = new Date(Date.now() + 9 * 3600e3); // 한국 시간
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  return 'Q' + ymd + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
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


  const info = table([
    ['접수번호', no], ['접수 시각', when], ['이름', d.name],
    ['이메일', `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>`, true],
    ['연락처', d.phone], ['문의 유형', d.type], ['관련 강의', d.course], ['제목', d.subject],
  ]);

  // 1) 운영자에게 — 실패하면 접수 실패로 처리
  const adminMail = addr => ({
      from: `${SITE} 문의 - ${d.name.replace(/[<>"]/g, '')} <${addr}>`,
      to: [TO],
      replyTo: d.email,
      subject: `[${SITE} 문의 ${no}] ${d.type} · ${d.subject}`,
      text: `새 고객 문의\n\n접수번호: ${no}\n접수 시각: ${when}\n이름: ${d.name}\n이메일: ${d.email}\n연락처: ${d.phone || '-'}\n유형: ${d.type}\n관련 강의: ${d.course || '-'}\n제목: ${d.subject}\n\n${d.message}\n\n고객에게 답장: ${d.email}`,
      html: frame('새 고객 문의', `${info}
<div style="margin:16px 0;padding:14px;background:#f6f5f2;border-radius:8px;white-space:normal">${nl2br(d.message)}</div>
<a href="${esc(replyLink)}" style="display:inline-block;background:#141414;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">고객에게 답장하기</a>
<p style="font-size:12px;color:#62646a;margin-top:12px">Gmail에서 '답장'을 누르거나 이 버튼을 누르면 고객(${esc(d.email)})에게 답장이 갑니다.</p>`),
    });
  try {
    try {
      await send(adminMail(FROM_ADDR), `admin-${no}`);
    } catch (e) {
      if (!e.domain) throw e;
      console.error('도메인 미인증, 예비 주소로 재시도:', e.message);
      await send(adminMail(TEST_FROM), `admin-test-${no}`);
    }
  } catch (e) {
    console.error('inquiry admin mail error', e && e.message);
    return res.status(502).json({ ok: false, error: '메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.' });
  }

  // 2) 고객에게 접수 확인 — 실패해도 문의 자체는 접수된 것으로 처리
  let confirmSent = true;
  try {
    await send({
      from: FROM,
      to: [d.email],
      replyTo: REPLY_TO,
      subject: `[${SITE}] 문의가 접수되었습니다 (${no})`,
      text: `${d.name}님, 문의가 접수되었습니다.\n\n접수번호: ${no}\n제목: ${d.subject}\n\n영업일 기준 1일 안에 이 주소로 답변드리겠습니다.\n이 메일은 발신 전용입니다. 추가로 전할 내용은 ${REPLY_TO}로 보내 주세요(접수번호 ${no} 포함).\n\n--- 문의 내용 ---\n${d.message}\n\n${SITE} 고객센터 ${REPLY_TO}`,
      html: frame('문의 접수 안내', `<p><b>${esc(d.name)}</b>님, 문의가 접수되었습니다.<br>영업일 기준 1일 안에 이 주소로 답변드리겠습니다.</p>
${table([['접수번호', no], ['문의 유형', d.type], ['관련 강의', d.course], ['제목', d.subject]])}
<div style="margin:16px 0;padding:14px;background:#f6f5f2;border-radius:8px">${nl2br(d.message)}</div>
<a href="mailto:${esc(REPLY_TO)}?subject=${encodeURIComponent(`Re: [${SITE} 문의 ${no}] ${d.subject}`)}" style="display:inline-block;background:#ff5b1f;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">고객센터에 추가 문의하기</a>
<p style="font-size:13px;color:#62646a">이 메일은 발신 전용 주소에서 보냈습니다. 추가로 전할 내용은 위 버튼을 누르거나 <a href="mailto:${esc(REPLY_TO)}">${esc(REPLY_TO)}</a>로 보내 주세요. 접수번호 ${no}를 함께 적어 주시면 빠르게 확인합니다.</p>`),
    }, `confirm-${no}`);
  } catch (e) {
    confirmSent = false;
    console.error('inquiry confirm mail error', e && e.message);
  }

  return res.status(200).json({ ok: true, no, confirmSent });
};

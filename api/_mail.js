// 메일 공통 모듈 (Resend). 파일명이 _로 시작해 API 주소로 노출되지 않습니다.
// Vercel 환경 변수
//   RESEND_API_KEY  Resend API 키 (필수)
//   COMPLAINT_TO    문의를 받을 이메일 (COMPLIAINT_TO, INQUIRY_TO도 인식)
//   COMPLAINT_FROM  고객이 답장할 때 받을 이메일 (고객에게 보내는 메일의 답장 주소)
//   MAIL_FROM       (선택) 보내는 주소. 기본값 no-reply@kunner.shop
const { Resend } = require('resend');

const env = (...k) => k.map(x => (process.env[x] || '').trim()).find(Boolean);
const clean = (s, n) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n); // 헤더 주입 방지

const SITE = clean(process.env.SITE_NAME, 40) || '배움상점';
const TO = env('COMPLAINT_TO', 'COMPLIAINT_TO', 'INQUIRY_TO') || 'kunnerkim@gmail.com';
const REPLY_TO = env('COMPLAINT_FROM') || TO;
// 보내는 주소는 Resend에서 인증한 도메인(kunner.shop)이어야 합니다. gmail.com 주소로는 보낼 수 없습니다.
const pickFrom = () => {
  const m = env('MAIL_FROM');
  if (m) return m;
  if (/@kunner\.shop$/i.test(REPLY_TO)) return REPLY_TO;
  return 'no-reply@kunner.shop';
};
const FROM_ADDR = pickFrom();
const FROM = `${SITE} <${FROM_ADDR}>`;
const TEST_FROM = 'onboarding@resend.dev'; // 도메인 인증이 안 됐을 때 운영자 메일용 예비 주소

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';

function frame(title, inner) {
  return `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:560px;margin:0 auto;color:#141414;line-height:1.6">
<div style="background:#ff5b1f;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;font-weight:700">${esc(SITE)} · ${esc(title)}</div>
<div style="border:1px solid #e6e6e3;border-top:0;padding:20px;border-radius:0 0 10px 10px">${inner}</div></div>`;
}

// rows: [제목, 값, 값이 이미 HTML이면 true]
function table(rows) {
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows
    .filter(r => r[1])
    .map(r => `<tr><th style="text-align:left;width:96px;padding:6px 8px;background:#f6f5f2;border:1px solid #e6e6e3;font-weight:600">${esc(r[0])}</th><td style="padding:6px 8px;border:1px solid #e6e6e3">${r[2] ? r[1] : esc(r[1])}</td></tr>`)
    .join('')}</table>`;
}

function button(href, label, bg = '#ff5b1f') {
  return `<a href="${esc(href)}" style="display:inline-block;background:${bg};color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">${esc(label)}</a>`;
}

let client, clientKey;
function resend() {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY가 설정되지 않았습니다.');
  if (!client || clientKey !== key) { client = new Resend(key); clientKey = key; }
  return client;
}

// 실패하면 예외. e.domain === true면 보내는 도메인 미인증 문제
async function send(msg, idempotencyKey) {
  const { data, error } = await resend().emails.send(msg, { idempotencyKey });
  if (error) {
    const e = new Error(error.name + ': ' + error.message);
    e.domain = /domain|verif/i.test(error.message || '');
    throw e;
  }
  return data;
}

module.exports = { SITE, TO, REPLY_TO, FROM_ADDR, FROM, TEST_FROM, env, esc, clean, nl2br, won, frame, table, button, send };

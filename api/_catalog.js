// 서버가 믿는 가격표. 결제 금액은 브라우저가 보낸 값이 아니라 여기서 계산합니다.
// index.html의 C, PLANS와 id·가격을 똑같이 맞춰 두어야 합니다. (파일명이 _로 시작해 API 주소로 노출되지 않음)
const LV = { '입문': 1, '중급': 2, '고급': 3 };
const COURSES = {
  c01: { t: '처음 배우는 파이썬 프로그래밍', lv: '입문', p: 59000 },
  c02: { t: '실무 웹 프론트엔드: React 완성', lv: '중급', p: 129000 },
  c03: { t: '대규모 백엔드 아키텍처 설계', lv: '고급', p: 189000 },
  c04: { t: '엑셀로 시작하는 데이터 분석', lv: '입문', p: 49000 },
  c05: { t: 'SQL 데이터 분석 실전', lv: '중급', p: 99000 },
  c06: { t: '머신러닝 모델 실전 운영', lv: '고급', p: 169000 },
  c07: { t: '피그마 UI 디자인 입문', lv: '입문', p: 69000 },
  c08: { t: '브랜드 아이덴티티 디자인', lv: '중급', p: 119000 },
  c09: { t: '퍼포먼스 마케팅 기초', lv: '입문', p: 59000 },
  c10: { t: '콘텐츠 마케팅 전략 수립', lv: '중급', p: 89000 },
  c11: { t: '스타트업 재무와 투자 유치', lv: '고급', p: 159000 },
  c12: { t: '비즈니스 중국어 회화', lv: '입문', p: 79000 },
};
const PLANS = {
  basic: { name: '베이직', r: 1, p: 19900 },
  pro: { name: '프로', r: 2, p: 39900 },
  all: { name: '올패스', r: 3, p: 59000 },
};
// 멤버십 회원가: 포함 등급은 0원, 미포함 강의는 20% 할인(100원 단위 반올림)
function unitPrice(id, planKey) {
  const c = COURSES[id];
  const P = PLANS[planKey];
  if (!P) return c.p;
  if (LV[c.lv] <= P.r) return 0;
  return Math.round((c.p * 0.8) / 100) * 100;
}

let client;
function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw Object.assign(new Error('STRIPE_SECRET_KEY가 설정되지 않았습니다.'), { status: 500 });
  if (!client) { const S = require('stripe'); client = (S.default || S)(process.env.STRIPE_SECRET_KEY); }
  return client;
}

// 브라우저가 "나는 이 멤버십 회원"이라고 주장하면 Stripe에서 실제 구독 상태를 확인
async function activePlan(subId) {
  if (!subId || !/^sub_/.test(subId)) return null;
  try {
    const sub = await stripe().subscriptions.retrieve(subId);
    if (!['active', 'trialing'].includes(sub.status)) return null;
    return PLANS[sub.metadata.plan] ? sub.metadata.plan : null;
  } catch { return null; }
}

function body(req) {
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  return b;
}
function origin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

module.exports = { LV, COURSES, PLANS, unitPrice, stripe, activePlan, body, origin };

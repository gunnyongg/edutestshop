// Supabase 서버 전용 연결과 로그인 확인
// 환경 변수: SUPABASE_URL, SUPABASE_SECRET_KEY(또는 SUPABASE_SERVICE_ROLE_KEY)
// 시크릿 키는 RLS를 우회하므로 절대 브라우저로 보내지 않습니다.
const { PLANS } = require('./_catalog');

const env = (...k) => k.map(x => (process.env[x] || '').trim()).find(Boolean);
const URL_ = () => env('SUPABASE_URL');
const SECRET = () => env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
const PUBLIC_KEY = () => env('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY');
const ready = () => !!(URL_() && SECRET() && PUBLIC_KEY());

let admin;
function db() {
  if (!ready()) throw Object.assign(new Error('로그인 기능이 아직 설정되지 않았습니다.'), { status: 503 });
  if (!admin) {
    const { createClient } = require('@supabase/supabase-js');
    admin = createClient(URL_(), SECRET(), { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return admin;
}

// Authorization: Bearer <access_token> 을 Supabase에 확인해 회원을 돌려줌. 실패하면 401 에러.
async function requireUser(req) {
  const h = String(req.headers.authorization || req.headers.Authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 4096) throw Object.assign(new Error('로그인이 필요합니다.'), { status: 401 });
  const { data, error } = await db().auth.getUser(token);
  if (error || !data || !data.user) throw Object.assign(new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'), { status: 401 });
  return data.user;
}

// DB에 기록된 활성 멤버십 등급 (없으면 null)
async function activePlanOf(userId) {
  const { data, error } = await db().from('memberships').select('plan,status,stripe_subscription').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data || !['active', 'trialing'].includes(data.status) || !PLANS[data.plan]) return null;
  return data;
}

// 공통 에러 응답: 내부 오류 내용은 숨기고 로그에만 남김
function fail(res, e, tag) {
  if (e && e.status && e.status < 500 || (e && e.status === 503)) return res.status(e.status).json({ ok: false, error: e.message });
  console.error(tag, e && e.message);
  return res.status(502).json({ ok: false, error: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
}

module.exports = { db, ready, requireUser, activePlanOf, fail, URL_, PUBLIC_KEY };

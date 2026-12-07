// 브라우저가 Supabase에 로그인하는 데 필요한 공개 설정값.
// 공개 키(publishable/anon)는 RLS로 보호되므로 공개되어도 됩니다. 시크릿 키는 절대 여기서 내보내지 않습니다.
const { ready, URL_, PUBLIC_KEY } = require('./_db');

module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (!ready()) return res.status(200).json({ ready: false });
  return res.status(200).json({ ready: true, url: URL_(), key: PUBLIC_KEY() });
};

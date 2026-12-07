# 배움상점 강의 스토어

녹화 강의를 단건 결제로 판매하고, 월 멤버십 등급에 포함된 강의는 0원에 담아 수강할 수 있는 강의 판매 사이트입니다. 빌드 과정 없이 `index.html` 하나로 동작합니다.

## 기능
- 강의 목록: 검색, 분야·난이도 필터, 인기·최신·가격 정렬
- 강의 상세: 커리큘럼, 장바구니 담기, 바로 구매
- 멤버십 3단계(베이직·프로·올패스): 포함 강의 0원, 미포함 강의 20% 할인
- 장바구니와 결제 화면(시연용, 실제 결제 없음)
- 내 강의실: 챕터별 진도 기록

## 실행
`index.html`을 브라우저로 열면 됩니다. 장바구니·구매·진도는 브라우저 localStorage에 저장됩니다.

## 실제 운영 전에 필요한 것
- PG 결제 연동(토스페이먼츠, 포트원 등)과 서버
- 회원 로그인과 주문·수강 데이터베이스
- 강의 영상 호스팅
- 하단 사업자 정보 입력

강의·강사·가격은 예시 데이터입니다.

## 고객 문의 메일 (api/inquiry.js, Resend)
메일 틀·보내는 주소·발송 헬퍼는 `api/_mail.js`에 모여 있고 결제 완료 메일도 같은 모듈을 씁니다.

문의 양식을 보내면 Vercel 서버 함수가 Resend로 두 통을 보냅니다.
- 운영자(kunnerkim@gmail.com)에게 문의 메일. 답장 주소가 고객 이메일이라 Gmail에서 '답장'하면 고객에게 갑니다.
- 고객에게 접수 확인 메일(접수번호 포함). 실패해도 문의 접수는 성공으로 처리합니다.

Vercel 프로젝트 Settings → Environment Variables:
| 이름 | 값 |
|---|---|
| RESEND_API_KEY | Resend API 키 (re_로 시작). 저장소에 절대 넣지 말 것 |
| COMPLAINT_TO | 문의를 받을 이메일 (예: kunnerkim@gmail.com). COMPLIAINT_TO, INQUIRY_TO도 인식 |
| COMPLAINT_FROM | 고객이 접수 확인 메일에 답장하면 받을 이메일 (예: kunnerkim@gmail.com) |
| MAIL_FROM | (선택) 보내는 주소. 기본값 no-reply@kunner.shop |

보내는 주소는 Resend에서 인증한 kunner.shop 도메인이어야 합니다. 도메인 인증이 안 된 상태에서는 운영자 메일만 onboarding@resend.dev로 보내고, 고객 접수 확인 메일은 보내지 않습니다.

## 결제 (Stripe 테스트 모드)
- `api/checkout.js`: 서버 가격표(`api/_catalog.js`)로 금액을 계산해 Stripe Checkout 결제 페이지를 만듭니다. 강의는 단건 결제, 멤버십은 월 정기결제(KRW).
- `api/verify.js`: 결제 후 돌아오면 Stripe에서 결제 완료를 확인하고 강의·멤버십을 지급합니다.
- `api/cancel.js`: 멤버십 해지 시 Stripe 구독을 취소합니다.
- 결제 완료 메일: `api/verify.js`가 결제를 확인하면 고객(Stripe 결제 페이지에 입력한 이메일)에게 Resend로 결제 완료 안내 메일을 보냅니다.
  - 내용: 이름, 주문번호, 결제 일시(한국 시간), 구매 항목과 항목별 금액, 총 결제 금액, 내 강의실(강의) 또는 포함 강의(멤버십) 버튼, 문의처. 테스트 모드 결제는 메일 상단에 테스트 결제 안내가 붙습니다.
  - 보내는 주소와 답장 주소는 문의 메일과 같습니다(`MAIL_FROM` → `COMPLAINT_FROM`이 @kunner.shop이면 그 주소 → no-reply@kunner.shop, 답장은 `COMPLAINT_FROM`).
  - 중복 발송 방지: Resend idempotency 키 `order-<세션 ID>`를 쓰고, 발송 후 강의 결제는 PaymentIntent, 멤버십은 Subscription의 metadata에 `receipt_sent=1`을 남겨 새로고침·재확인 때 다시 보내지 않습니다.
  - 메일 발송이 실패해도 결제 확인과 강의 지급은 정상 처리되고, 응답의 `receiptSent`만 false가 됩니다.
- 멤버십 회원가는 Stripe에서 구독이 실제로 활성일 때만 적용됩니다.

Vercel 환경 변수:
| 이름 | 값 |
|---|---|
| STRIPE_SECRET_KEY | Stripe 테스트 시크릿 키 (sk_test_로 시작). 저장소에 넣지 말 것 |
| SITE_URL | (선택) 결제 후 돌아올 주소. 기본값은 요청한 도메인 |

강의 가격을 바꿀 때는 `index.html`의 `C`, `PLANS`와 `api/_catalog.js`를 함께 고쳐야 합니다.
테스트 카드: 4242 4242 4242 4242 / 미래 만료일 / 아무 CVC.

## 회원 로그인과 DB (Supabase)
- 로그인: 이메일 매직링크 또는 메일 인증 코드. 비밀번호를 만들지도 저장하지도 않음. 기본은 브라우저를 닫으면 로그아웃(공용 PC 대비), "로그인 유지"를 고른 경우만 기기에 보관.
- DB: `supabase/schema.sql`. 이메일은 Supabase 인증에만 있고, purchases·memberships·progress 테이블에는 회원번호(UUID)만 저장. 이름·연락처·카드정보는 저장하지 않음.
- 행 단위 보안(RLS): 회원은 자기 행만 읽기. 구매·멤버십 기록은 서버(시크릿 키)만 씀. 진도는 본인만 읽기·쓰기.
- 결제 지급: `/api/verify`(결제 후 복귀)와 `/api/stripe-webhook`(Stripe 서버 알림)이 같은 지급 함수(`api/_fulfill.js`)를 호출. 몇 번 불려도 결과 동일.
- 회원 탈퇴: `/api/delete-account`가 멤버십 구독을 취소하고 계정을 삭제하면 모든 기록이 함께 삭제됨.
- 보안 헤더: `vercel.json` (CSP, HSTS, 프레임 차단 등).

추가 환경 변수:
| 이름 | 값 |
|---|---|
| SUPABASE_URL | Supabase 프로젝트 URL |
| SUPABASE_PUBLISHABLE_KEY | 공개 키(sb_publishable_… 또는 예전 anon 키). 브라우저에 공개됨 |
| SUPABASE_SECRET_KEY | 시크릿 키(sb_secret_… 또는 예전 service_role 키). 서버 전용, 절대 공개 금지 |
| STRIPE_WEBHOOK_SECRET | Stripe 웹훅 서명 키(whsec_…) |

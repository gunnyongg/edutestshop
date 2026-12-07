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

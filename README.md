# 자기소개와 나만의 공간 · ALEPH 08

[공개 홈페이지](https://haein-passkey-08.biglime64.chatgpt.site/) · [1번 원본](https://haein20304-0922.github.io/hi---portfolio/resume-preview/)

소개와 주요 경험은 로그인 없이 열립니다. **나만의 공간**에서 가상의 별칭을 정하고 패스키를 등록하면 계정별 일정, 작업 노트, 메모를 볼 수 있습니다. 실제 개인정보를 적지 마세요. 시연용이며 계정 복구와 가입 속도 제한은 구현하지 않았습니다.

## 공개 배포

- index.html, vault.css, vault.js가 화면을 구성합니다. vault.js의 auth가 등록과 로그인을 시작합니다.
- worker.mjs가 HTTPS 요청을 받고 schema.sql의 D1 테이블을 사용합니다. /api/options에서 챌린지를 발급하고 /api/verify에서 한 번만 사용합니다. SimpleWebAuthn이 출처와 RP ID, 사용자 확인, 로그인 서명을 검증합니다. 서버는 공개키를 users.keys_json에 저장합니다.
- /api/private는 세션 소유자가 다르면 거절합니다. /api/me는 본인 자료만 반환합니다. /api/save와 /api/delete는 본인에게만 허용합니다. 마지막 키는 삭제할 수 없습니다.
- 세션은 30분간 유지됩니다. 닫기만 하면 로그인이 유지되므로 공용 PC에서는 /api/logout을 호출하는 로그아웃 버튼을 누르세요.
- 빌드는 npm run build로 실행합니다. 배포 시 schema.sql을 적용한 DB 바인딩이 필요합니다. 다른 도메인에 배포한다면 worker.mjs의 host와 테스트의 호스트를 함께 변경하세요. 도메인별로 패스키를 새로 등록해야 합니다.

## 로컬 실습 및 검증

Node.js 24와 Chrome에서 npm ci 후 npm start를 실행하고 http://localhost:8188/ 에 접속합니다. server.mjs는 별도 로컬 SQLite 서버입니다. 로컬 DB, 패스키, 세션을 배포 서버로 복사하지 않습니다.

- npm test — 로컬 서버와 Chrome 가상 인증기 테스트
- npm run build 후 node test-worker.mjs — 배포용 Worker와 메모리 D1 대역을 연결한 테스트. 실제 서비스에 요청하지 않습니다.
- node evidence.mjs 후 node report.mjs — 임시 로컬 DB에서 검증하고 evidence 폴더에 결과를 생성합니다. 설명서의 파일명과 행 번호는 로컬 실습본 기준입니다.

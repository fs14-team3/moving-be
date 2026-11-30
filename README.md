# moving-be

무빙(이사 소비자와 기사님 견적 매칭 서비스)의 백엔드 API입니다.

## 기술 스택

Node.js 24 · Express 5 · TypeScript · Prisma 7 · PostgreSQL 18 · Helmet · ESLint · Prettier · Knip · Husky · GitHub Actions · AWS (EC2 · RDS · S3) · PM2 · Nginx

## 시작하기

요구 사항: Node.js 24 (`.nvmrc`), npm 11+, PostgreSQL 18 (운영 DB와 같은 버전)

```bash
nvm use
npm install
cp .env.example .env     # DATABASE_URL을 로컬 DB에 맞게 수정
npm run prisma:generate
npm run dev              # http://localhost:4000/api/health
```

## 환경 변수

| 이름                                 | 예시                                                    | 설명                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                               | `4000`                                                  | API 서버 포트                                                                                                                                                                     |
| `HOST`                               | `127.0.0.1`                                             | 바인딩 주소. 생략 시 모든 인터페이스, 운영(Nginx 뒤)은 `127.0.0.1`                                                                                                                |
| `CLIENT_ORIGIN`                      | `http://localhost:3000`                                 | CORS 허용 프론트 주소                                                                                                                                                             |
| `DATABASE_URL`                       | `postgresql://…@localhost:5432/moving`                  | PostgreSQL 연결 문자열                                                                                                                                                            |
| `TEST_DATABASE_URL`                  | `postgresql://…@localhost:5432/moving_test`             | `npm test` 전용 DB. 테스트가 모든 행을 지우므로 `DATABASE_URL`과 다른 DB를 사용합니다                                                                                             |
| `NODE_ENV`                           | `development`                                           | `development` / `production`                                                                                                                                                      |
| `LOG_LEVEL`                          | `info`                                                  | 로그 레벨 (`trace`, `debug`, `info`, `warn`, `error`, `fatal`, `silent`). 생략하면 `info`                                                                                         |
| `SENTRY_DSN`                         | `https://…@o0.ingest.sentry.io/0`                       | Sentry 에러 수집 DSN. 생략하면 Sentry를 사용하지 않습니다 (로컬은 생략)                                                                                                           |
| `TRUST_PROXY`                        | `0`                                                     | 신뢰할 프록시 홉 수. 로컬 `0`, Nginx 뒤 `1`, Cloudflare·로드밸런서 + Nginx는 `2`                                                                                                  |
| `RATE_LIMIT_DISABLED`                | `true`                                                  | `true`면 요청 제한을 끕니다. 생략하거나 다른 값이면 제한합니다                                                                                                                    |
| `AWS_REGION`                         | `ap-southeast-2`                                        | 이미지 업로드 S3 버킷의 리전. 아래 두 값과 함께 생략하면 업로드 API만 503을 반환합니다 (로컬은 생략 가능)                                                                         |
| `S3_BUCKET`                          | `moving-images`                                         | 이미지 업로드 S3 버킷 이름. 자격 증명은 로컬 `aws login`, EC2 인스턴스 역할에서 가져옵니다                                                                                        |
| `IMAGE_BASE_URL`                     | `https://images.production.moving-platform.cdn.example` | 이미지 주소 (끝 `/` 제외). moving-fe의 `IMAGE_BASE_URL`과 같은 값                                                                                                                 |
| `CLOUDFRONT_KEY_PAIR_ID`             | `K2ABCDEFGHIJKL`                                        | 작업 사진 서명 URL에 쓰는 CloudFront 공개 키 ID (`proof-photos/*` 동작이 신뢰하는 키 그룹의 키). 아래 값과 함께 없으면 작업 사진 확정과, 사진이 있는 목록 조회가 503을 반환합니다 |
| `CLOUDFRONT_PRIVATE_KEY`             | `"-----BEGIN PRIVATE KEY-----\n…"`                      | 위 공개 키의 PEM 개인 키. 큰따옴표로 감싸고 줄바꿈은 `\n`으로 적습니다                                                                                                            |
| `GEMINI_API_KEY`                     | `your-gemini-api-key`                                   | 리뷰 요약 생성에 사용하는 Google Gemini API 키                                                                                                                                    |
| `GEMINI_KEYWORD_API_KEY`             | `your-gemini-api-key`                                   | 리뷰 키워드 추출에 사용하는 Google Gemini API 키                                                                                                                                  |
| `HOLIDAY_API_KEY`                    | `발급받은_일반_인증키`                                  | 공공데이터포털 특일 정보(공휴일) API 키. 없으면 정적 공휴일 목록을 사용합니다                                                                                                     |
| `SESSION_SECRET`                     | 32자 이상 임의 문자열                                   | 세션 쿠키 서명 키                                                                                                                                                                 |
| `SOCIAL_OAUTH_STATE_SECRET`          | 32자 이상 임의 문자열                                   | 소셜 로그인 `state` 서명 키                                                                                                                                                       |
| `FRONTEND_URL`                       | `http://localhost:3000`                                 | 소셜 로그인 후 돌아갈 프론트 주소                                                                                                                                                 |
| `SOCIAL_LOGIN_REDIRECT_PATH`         | `/`                                                     | 소셜 로그인 후 이동할 프론트 경로. 생략하면 `/`                                                                                                                                   |
| `{KAKAO,NAVER,GOOGLE}_CLIENT_ID`     | `발급받은_Client_ID`                                    | 소셜 로그인 앱 ID. `KAKAO_CLIENT_ID`는 주소 좌표 변환(카카오 로컬 API)에도 사용합니다                                                                                             |
| `{KAKAO,NAVER,GOOGLE}_CLIENT_SECRET` | `발급받은_Client_Secret`                                | 소셜 로그인 앱 시크릿                                                                                                                                                             |
| `{KAKAO,NAVER,GOOGLE}_CALLBACK_URL`  | `http://localhost:4000/api/auth/kakao/callback`         | 소셜 로그인 콜백 주소                                                                                                                                                             |

새 환경 변수를 추가하면 `.env.example`과 이 표를 같은 PR에서 수정합니다.

작업 사진을 사용하는 환경에서는 `IMAGE_BASE_URL`에 CloudFront 배포 도메인이나 대체 도메인을 설정합니다.
`proof-photos/*`에 서명 URL을 요구하고 해당 S3 객체의 직접 조회를 차단합니다.

`CLIENT_ORIGIN`은 쉼표로 여러 origin을 지정할 수 있습니다. 경로나 끝의 `/`는 넣지 않습니다.

`src/config/env.ts`가 시작할 때 모든 환경 변수를 검사하고, 잘못된 값이 있으면 변수 이름과 이유를 출력한 뒤 종료합니다.
`NODE_ENV=production`에서는 `DATABASE_URL`, `CLIENT_ORIGIN`, `FRONTEND_URL`, `SOCIAL_OAUTH_STATE_SECRET`과 소셜 로그인 변수 9개가 필수입니다.
`prisma generate`도 이 파일을 읽으므로 운영 환경의 빌드도 필수 값이 없으면 실패합니다.

## 명령어

| 명령어                   | 설명                                             |
| ------------------------ | ------------------------------------------------ |
| `npm run dev`            | 개발 서버 (tsx watch, 로그는 pino-pretty로 출력) |
| `npm run build`          | Prisma Client 생성 + `dist/`로 컴파일            |
| `npm start`              | 빌드 결과 실행                                   |
| `npm run lint`           | ESLint 검사 (`lint:fix`로 자동 수정)             |
| `npm run lint:api`       | `docs/api/openapi.ko.yaml` 명세 검사             |
| `npm run typecheck`      | 타입 검사                                        |
| `npm run knip`           | 사용하지 않는 파일·export·의존성 검사            |
| `npm run format:check`   | Prettier 검사 (`format`으로 수정)                |
| `npm test`               | 테스트 실행 (Vitest)                             |
| `npm run prisma:migrate` | 마이그레이션 생성 및 로컬 DB 적용                |
| `npm run prisma:deploy`  | 기존 마이그레이션을 DB에 적용                    |
| `npm run prisma:seed`    | 빈 개발 DB에 시드 데이터 추가                    |
| `npm run prisma:studio`  | Prisma Studio                                    |

`npm test`는 `TEST_DATABASE_URL`의 DB에 마이그레이션을 적용한 뒤 실행하고, 테스트마다 모든 행을 지웁니다.
개발 DB와 다른 DB를 미리 만들어 둡니다 (예: `createdb moving_test`).

시드 데이터의 날짜는 실행한 날을 기준으로 만듭니다. 이미 시드 데이터가 있는 DB에서는 실패하므로, 다시 채울 때는 `npx prisma migrate reset`으로 DB를 비운 뒤 `npm run prisma:seed`를 실행합니다.

## 구조

`routes → controllers → services` 순서로 호출합니다.

초기 설계 문서: [ERD](docs/db/erd.ko.md) · [OpenAPI 초안](docs/api/openapi.ko.yaml). DB 정의는 `prisma/schema.prisma`와 `prisma/migrations/`를 기준으로 합니다. OpenAPI 문서는 로컬 `http://localhost:4000/api/docs/` 또는 [dev 서버 Swagger UI](https://api.dev.helpisa.com/api/docs/)에서 볼 수 있고, 원본 YAML은 `GET /api/openapi.yaml`에서 받을 수 있습니다. 문서에 정의된 API 중 아직 구현되지 않은 경로가 있습니다.

```text
src/
  app.ts            Express 앱과 공통 미들웨어
  server.ts         서버 실행 진입점
  config/           환경 변수와 기본값
  errors/           AppError, 공통 에러 코드와 상태
  routes/           URL → controller 연결 (/api 아래)
  controllers/      요청/응답 처리
  services/         비즈니스 규칙, Prisma 쿼리, 트랜잭션
  middlewares/      인증, 에러 처리 등
  validators/       요청 검증 스키마
  lib/              Prisma 등 외부 클라이언트
  utils/            공통 유틸
  types/            Express 타입 확장 (req.user)
  generated/        Prisma Client (생성물, 커밋 안 함)
tests/              Vitest + supertest 테스트
```

## 실행 및 상태 확인

- `GET /api/health`: 프로세스 생존 확인. DB 연결 없이 200을 반환합니다.
- `GET /api/ready`: DB에 `SELECT 1`을 실행합니다. DB 오류 시 503을 반환합니다. 배포 직후 확인용입니다.
- `GET /api/docs/`: Swagger UI에서 OpenAPI 초안을 보여줍니다.
- 로그는 stdout에 JSON으로 한 줄씩 남깁니다. 요청마다 `Request-ID` 응답 헤더를 발급하고, 요청 로그의 `req.id`에 같은 값을 남깁니다. 요청 로그에는 메서드, 쿼리를 뺀 경로, 상태 코드, 응답 시간, 로그인한 사용자 ID만 남기고 5xx는 원인 오류를 함께 남깁니다. 성공한 `/api/ready` 요청은 남기지 않습니다.
- `GET /api/openapi.yaml`: OpenAPI 초안 파일을 제공합니다. 실행 시 프로젝트 루트의 `docs/api/openapi.ko.yaml` 파일이 필요합니다.
- DB 연결은 드라이버 기본 설정을 사용합니다. 연결 및 쿼리 대기 시간에 별도 제한을 설정하지 않습니다 (`src/lib/prisma.ts`).
- `SIGINT` / `SIGTERM`: 새 연결 수락 중단 → 진행 중인 HTTP 요청 완료 → Prisma 연결 해제 순으로 종료합니다. 10초를 넘기면 실패 상태로 종료합니다. PM2/Nginx의 종료 유예 시간도 이에 맞춰 설정합니다.
- 요청 제한(`src/middlewares/rate-limit.ts`)은 `TRUST_PROXY`로 찾은 클라이언트 IP별로 셉니다. 횟수는 프로세스 메모리에 있어 재시작하면 초기화되고, PM2를 여러 인스턴스로 띄우면 인스턴스마다 따로 셉니다. `RATE_LIMIT_DISABLED=true`로 끌 수 있습니다.
- `TRUST_PROXY`는 실제 Nginx / 로드밸런서 경로와 맞춰야 합니다. 앱에 직접 접근 가능한 배포에서 무조건 `1`로 설정하지 않습니다. 운영에서는 `HOST=127.0.0.1`로 앱을 Nginx 뒤에만 노출합니다.
- 운영 실행은 `NODE_ENV=production npm start`를 사용합니다.

## 배포

| 환경 | 브랜치    | 프론트                  | API                             |
| ---- | --------- | ----------------------- | ------------------------------- |
| dev  | `develop` | https://dev.helpisa.com | https://api.dev.helpisa.com/api |
| prod | `main`    | https://helpisa.com     | https://api.helpisa.com/api     |

- 머지 후 CI가 통과하면 자동으로 배포됩니다. 진행 상황은 Actions 탭의 `Deploy`에서 확인합니다.
- 스키마를 바꾸면 `npm run prisma:migrate`로 만든 마이그레이션 파일을 같은 PR에 커밋합니다. CI가 검사합니다.
- 서버의 환경 변수는 Parameter Store `/moving/<dev|prod>/`에 있습니다. `scripts/deploy.sh`가 배포할 때마다 이 값으로 릴리스의 `.env`를 만듭니다. 파라미터 이름은 환경 변수 이름과 같고, 비밀 값은 `SecureString`, 나머지는 `String`으로 저장합니다.
- 값을 바꾸려면 `aws ssm put-parameter --name /moving/dev/<이름> --type SecureString --value file://<값 파일> --overwrite`로 저장한 뒤 Actions의 `Deploy`를 다시 실행합니다. 값에 작은따옴표(`'`)는 쓸 수 없고, `CLOUDFRONT_PRIVATE_KEY`는 실제 줄바꿈으로 저장합니다.
- 환경 변수를 추가하는 PR은 머지 전에 dev와 prod 파라미터를 만듭니다. 운영 필수 값이 없으면 빌드 단계에서 배포가 멈추고 기존 릴리스가 유지됩니다.

## 협업 규칙

브랜치 전략, 커밋 형식, PR 규칙은 [CONTRIBUTING.md](https://github.com/fs14-team3/.github/blob/main/CONTRIBUTING.md)를 따릅니다.

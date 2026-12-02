# 무빙 백엔드

무빙 백엔드는 견적 요청과 확정, 채팅, 리뷰를 처리하는 Express 5 API 서버입니다.

[OpenAPI 명세](docs/api/openapi.yaml) · [ERD](docs/db/erd.md) · [프로젝트와 시스템 구성](https://github.com/fs14-team3) · [프론트엔드](https://github.com/fs14-team3/moving-fe/tree/develop)

## 기술 스택

| 영역             | 기술                                                                   |
| ---------------- | ---------------------------------------------------------------------- |
| 서버             | Node.js 24, Express 5, TypeScript 5                                    |
| 데이터           | PostgreSQL 18, Prisma 7                                                |
| 인증             | express-session, connect-pg-simple, bcrypt, Google·카카오·네이버 OAuth |
| 실시간           | Socket.IO 4                                                            |
| 백그라운드 작업  | pg-boss                                                                |
| 요청 검증과 명세 | Zod 4, OpenAPI 3, Swagger UI, Redocly CLI                              |
| 이미지           | Amazon S3, CloudFront 서명 URL, multer, sharp                          |
| 외부 서비스      | Gemini API, 카카오 로컬 API, 공휴일 API, Sentry                        |
| 로그             | pino                                                                   |
| 테스트와 검사    | Vitest, Supertest, ESLint, Prettier, knip                              |
| 커밋             | Husky, lint-staged, commitlint, gitleaks                               |
| 배포             | GitHub Actions, AWS Systems Manager, EC2, Nginx, PM2                   |

## 폴더 구조

```text
src/
├── server.ts       HTTP·Socket.IO 서버 시작과 pg-boss 작업 등록
├── app.ts          Express 미들웨어와 라우터 연결
├── routes/         경로별 인증·역할 확인과 컨트롤러 연결
├── controllers/    요청 검증, 서비스 호출, 응답
├── services/       업무 규칙, Prisma 쿼리와 트랜잭션
├── validators/     Zod 요청 스키마
├── middlewares/    세션, 인증과 역할 확인, CORS, 요청 로그, 오류 응답
├── socket/         채팅 Socket.IO 이벤트
├── lib/            DB 풀, Prisma Client, pg-boss, S3, 로거, 외부 API 클라이언트
├── utils/          커서 페이지네이션, 날짜, 예상 이사 비용 계산 같은 공통 함수
├── errors/         AppError와 오류 코드 목록
├── config/         환경 변수 읽기
└── types/          Express와 세션 타입 확장
prisma/             스키마, 마이그레이션, 시드
tests/              Vitest와 Supertest 테스트
docs/               OpenAPI 명세와 ERD
scripts/            서버 배포 스크립트
```

## 로컬 실행

Node.js 24, npm 11과 PostgreSQL 18을 사용합니다.

```bash
nvm use
npm ci
cp .env.example .env
createdb moving
openssl rand -hex 32
```

마지막 명령의 출력값을 `.env`의 `SESSION_SECRET`에 넣습니다. Prisma도 설정 파일을 읽을 때 이 값을 검사합니다. `DATABASE_URL`에는 방금 만든 `moving` DB와 로컬 PostgreSQL 계정을 지정합니다.

```bash
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run dev
```

시드는 빈 개발 DB에 예시 계정과 견적을 채우는 선택 단계입니다. `http://localhost:4000/api/ready`에서 `{"status":"ready"}`를 확인한 뒤 [로컬 Swagger UI](http://localhost:4000/api/docs/) 또는 [프론트엔드](https://github.com/fs14-team3/moving-fe/tree/develop)를 엽니다.

### 환경 변수

기본 실행에는 DB 연결과 세션 서명값이 필요합니다. 아래의 외부 연동 값은 해당 기능을 사용할 때 설정합니다. [.env.example](.env.example)

| 변수                                                                      | 용도                                                                                                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`, `SESSION_SECRET`                                          | PostgreSQL 연결 문자열과 32자 이상의 임의 세션 서명값                                                                                |
| `TEST_DATABASE_URL`                                                       | 테스트 전용 DB. 테스트가 행을 삭제하므로 별도 DB를 지정합니다.                                                                       |
| `PORT`, `HOST`, `NODE_ENV`                                                | 로컬 포트 기본값 4000. 운영에서는 `production`으로 실행하고 Nginx 뒤에서 `127.0.0.1`에 바인딩합니다.                                 |
| `CLIENT_ORIGIN`, `TRUST_PROXY`                                            | 쿠키 요청을 허용할 프론트 origin 목록(쉼표 구분)과 신뢰할 프록시 홉 수. 로컬은 `http://localhost:3000`과 `0`입니다.                  |
| `RATE_LIMIT_DISABLED`                                                     | `true`면 IP별 요청 제한을 끕니다. 생략하면 제한을 적용합니다.                                                                        |
| `LOG_LEVEL`, `SENTRY_DSN`                                                 | 로그 레벨(기본 `info`)과 Sentry 오류 수집 주소                                                                                       |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`         | Google 로그인 앱 정보와 백엔드 콜백 URL                                                                                              |
| `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_CALLBACK_URL`            | 카카오 로그인 앱 정보와 콜백. 예상 이사 비용 계산의 주소 검색도 이 REST API 키를 사용하며 카카오맵 사용 설정이 필요합니다.           |
| `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `NAVER_CALLBACK_URL`            | 네이버 로그인 앱 정보와 백엔드 콜백 URL                                                                                              |
| `SOCIAL_OAUTH_STATE_SECRET`, `FRONTEND_URL`, `SOCIAL_LOGIN_REDIRECT_PATH` | 소셜 로그인 state 서명용 별도 임의 문자열(32자 이상), 로그인 후 돌아갈 프론트 주소와 경로                                            |
| `AWS_REGION`, `S3_BUCKET`, `IMAGE_BASE_URL`                               | 이미지 업로드 리전·버킷·조회 주소. 프론트에도 같은 이미지 주소를 설정합니다. 로컬은 AWS 자격 증명, EC2는 인스턴스 역할을 사용합니다. |
| `CLOUDFRONT_KEY_PAIR_ID`, `CLOUDFRONT_PRIVATE_KEY`                        | 작업·파손 사진 조회 URL에 서명하는 공개 키 ID와 PEM 개인 키. `proof-photos/*`에 서명 URL을 요구합니다.                               |
| `GEMINI_API_KEY`, `GEMINI_KEYWORD_API_KEY`                                | 각각 기사님 리뷰 요약 생성과 리뷰별 키워드 분석에 쓰는 키                                                                            |
| `HOLIDAY_API_KEY`                                                         | 예상 비용 계산에 쓰는 공휴일 정보 인증키. 조회할 수 없을 때는 정적 공휴일 목록을 사용합니다.                                         |

### 검증

`createdb moving_test`로 테스트 전용 DB를 만들고 `.env`의 `TEST_DATABASE_URL`을 해당 DB에 맞춘 뒤 `npm test`를 실행합니다. 테스트가 마이그레이션을 적용합니다. `npm run lint:api`는 OpenAPI 명세를, `npm run build`는 Prisma Client 생성과 TypeScript 컴파일을 확인합니다. [전체 명령어](package.json) · [협업 규칙](https://github.com/fs14-team3/.github/blob/main/CONTRIBUTING.md)

## 배포

`develop`은 개발 환경, `main`은 운영 환경에 배포합니다. push CI를 통과하면 GitHub Actions가 Systems Manager Run Command로 EC2에 배포를 요청합니다. 서버는 Parameter Store `/moving/<dev|prod>/`의 값으로 새 릴리스의 `.env`를 만들고, 빌드와 DB 마이그레이션을 마친 뒤 PM2를 다시 로드합니다. 준비 상태 확인에 실패하면 이전 릴리스로 되돌립니다. [배포 워크플로](.github/workflows/deploy.yml) · [서버 배포 스크립트](scripts/deploy.sh)

파라미터 이름은 환경 변수 이름과 같고, 비밀 값은 `SecureString`, 나머지는 `String`으로 저장합니다. 환경 변수를 추가하는 PR은 머지 전에 dev와 prod 파라미터를 만듭니다. 운영 필수 값이 없으면 빌드 단계에서 배포가 멈추고 기존 릴리스가 유지됩니다. 값을 바꾼 뒤에는 Actions의 `Deploy`를 다시 실행합니다.

`GET /api/health`는 프로세스 응답을, `GET /api/ready`는 DB 연결을 확인합니다. API 오류 응답의 `Request-ID`로 서버 로그에서 해당 요청을 찾을 수 있습니다.

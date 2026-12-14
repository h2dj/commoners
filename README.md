# commoners · 빈고 커머너 16유형

커먼즈를 만드는 사람들 16유형 검사입니다.

| 주소 | 누가 | 내용 |
| --- | --- | --- |
| `/` | 참가자 | 16문항 검사, 결과 확인, 공동 집계에 저장. 한 기기에서 2번 이상 저장하면 그중 '나의 유형'을 고르는 안내 표시. 결과 화면에서 **빈고에게 바라는 한 가지**(200자) 보내기 |
| `/stats` | 누구나 | 공개 집계. **나의 유형(1인 1개)** 탭과 **전체 검사 결과** 탭. 16유형별 수·비율, 네 축 방향. 이름·개별 기록 없음. 하단에 **빈고에게 바라는 것** 카드(최근 300개). 30초마다 자동 갱신(행사장 화면용) |
| `/admin` | 운영진 | 관리자 키로 유형 분포와 개별 기록 조회·삭제, 바라는 글 삭제, **전체 초기화** |

Vercel 무료(Hobby) 요금제와 Neon 무료 Postgres로 비용 없이 운영할 수 있게 구성했습니다.

## 구성

| 경로 | 내용 |
| --- | --- |
| `public/` | 참가자·운영진 화면(HTML, JS, 유형 목록). 원본 그대로 |
| `api/results.js` | `POST /api/results` 결과 저장 |
| `api/stats.js` | `GET /api/stats?tag=` 공개 집계(유형별 수만: 전체 `counts`, 1인 1개 `people.counts`, 바라는 글, 행사 태그 목록). `tag`를 주면 그 행사만 |
| `api/wishes.js` | `POST /api/wishes` 빈고에게 바라는 한 가지 저장 |
| `api/admin/wishes/[id].js` | `DELETE /api/admin/wishes/<id>` 바라는 글 삭제(관리자 키) |
| `api/mine.js` | `GET /api/mine?device=` 이 기기의 저장 결과와 나의 유형, `POST /api/mine` 나의 유형 선택 |
| `api/admin/results/index.js` | `GET /api/admin/results?offset=` 집계·기록 조회, `DELETE /api/admin/results?confirm=all` 전체 초기화(관리자 키) |
| `api/admin/results/[id].js` | `DELETE /api/admin/results/<id>` 기록 삭제(관리자 키) |
| `lib/` | 입력 검사, DB 연결, 관리자 키 확인 |
| `vercel.json` | `/admin` 주소, 보안 헤더, 서울 리전(`icn1`) |
| `local/server.py` | 예전 방식(Python + SQLite) 로컬 실행용. Vercel에는 올라가지 않음 |

저장 규칙은 원본 `server.py`와 같습니다. 무작위 ID, 선택 입력한 이름·별명(40자 이내), 유형 코드, 네 축 점수, 저장 시각, 같은 기기의 결과를 묶는 무작위 기기 번호만 저장하고 같은 ID로 다시 보내면 한 건으로 처리합니다. 테이블은 첫 요청 때 자동으로 만들어집니다.

## Vercel에 배포하기

준비물: 이 저장소에 접근할 수 있는 GitHub 계정. 신용카드는 필요 없습니다.

### 1. 프로젝트 만들기

1. [vercel.com/signup](https://vercel.com/signup)에서 **Hobby** 를 고르고 **Continue with GitHub** 로 가입합니다.
2. 대시보드에서 **Add New… → Project** 를 누르고 `h2dj/commoners` 저장소의 **Import** 를 누릅니다. 저장소가 보이지 않으면 **Adjust GitHub App Permissions** 에서 이 저장소 접근을 허용합니다.
3. 설정은 그대로 둡니다. Framework Preset은 **Other**, Root Directory는 `./`, 빌드 명령은 비워 둡니다.
4. **Deploy** 를 누릅니다. 첫 배포는 화면만 열리고 저장은 아직 실패합니다. 아래 2~4단계를 마치면 저장됩니다.

### 2. 무료 데이터베이스(Neon Postgres) 연결

1. 프로젝트 화면 위쪽 **Storage** 탭 → **Create Database** → **Neon** (Serverless Postgres) → **Continue**.
2. 지역은 **Singapore** (서울과 가장 가까운 곳), 요금제는 **Free** 를 고르고 만듭니다.
3. 연결할 프로젝트로 `commoners` 를 선택하고 Production·Preview·Development 환경을 모두 체크해 **Connect** 합니다. `DATABASE_URL` 환경 변수가 자동으로 추가됩니다.

### 3. 관리자 키 설정

1. 12자 이상의 키를 정합니다. 한글·띄어쓰기도 쓸 수 있지만, 길고 추측하기 어려울수록 안전합니다. 무작위 키를 만들려면 Windows PowerShell에서 아래 명령을 실행합니다(Python 필요).

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

2. 프로젝트 **Settings → Environment Variables** 에서 Key `COMMONER_ADMIN_KEY`, Value에 만든 키를 넣고 **Save** 합니다. 키는 운영진만 알도록 따로 보관하세요.

### 4. 다시 배포

환경 변수는 새 배포부터 적용됩니다. **Deployments** 탭에서 가장 최근 배포의 **⋯ → Redeploy** 를 누릅니다.

### 5. 확인하고 QR 만들기

1. 배포가 끝나면 `https://<프로젝트이름>.vercel.app/` 주소가 생깁니다. 휴대전화로 검사를 마치고 **공동 집계에 저장** 을 눌러 "행사 집계에 저장했어요."가 나오는지 봅니다.
2. `https://<프로젝트이름>.vercel.app/admin` 에서 관리자 키를 넣어 기록이 보이는지 확인하고 시험 기록을 삭제합니다.
3. 참가자 주소로 QR을 만들어 행사에 씁니다. 원하는 도메인이 있으면 **Settings → Domains** 에서 연결할 수 있습니다.

이후 `main` 브랜치에 변경을 올리면 Vercel이 자동으로 다시 배포합니다. 다른 브랜치에 올리면 미리보기 주소가 따로 만들어집니다.

## 행사 당일 흐름

1. **행사 직전**: `/admin` → 맨 아래 **전체 초기화** → `초기화` 입력. 시험 기록, 나의 유형 선택, 바라는 글이 모두 지워집니다.
2. **행사 중**: 참가자는 `/`에서 검사 후 저장. 같은 휴대전화로 여러 번 저장하면 결과 화면과 첫 화면에 **나의 유형 고르기**가 나타납니다. 고르지 않으면 처음 저장한 결과가 나의 유형으로 집계됩니다.
3. **바라는 것**: 결과 화면에서 참가자가 적은 글은 이름 없이 유형과 함께 `/stats` 하단에 카드로 바로 공개됩니다. 운영진은 `/admin`의 **빈고에게 바라는 것** 목록에서 맞지 않는 글을 삭제할 수 있습니다.
4. **행사장 화면**: `/stats`를 띄워 둡니다. 기본 탭은 한 사람(기기)당 하나만 세는 **나의 유형**, 옆 탭은 저장된 모든 결과입니다.

'한 사람'은 한 브라우저로 셉니다. 저장할 때 브라우저에 무작위 번호를 하나 남겨 같은 기기의 결과를 묶으며, 다른 브라우저나 시크릿 창에서 검사하면 다른 사람으로 집계됩니다. 이 번호는 이름이나 기기 정보와 연결되지 않습니다.

## 행사별로 보기(행사 태그)

결과를 저장할 때 참가자가 **행사 태그**(선택, 30자 이내)를 적을 수 있습니다. 같은 태그끼리 모아 `/stats`의 **행사 태그** 선택에서 그 행사 참가자 분포와 바라는 글만 볼 수 있습니다.

- 띄어쓰기, 앞의 `#`, 영문 대소문자는 구분하지 않습니다. `#빈고 송년회`와 `빈고송년회`는 같은 태그입니다.
- **QR에 태그를 넣으면 참가자가 따로 적지 않아도 됩니다.** 참가자 주소 뒤에 `?tag=태그`를 붙여 QR을 만드세요. 예: `https://commoners-eight.vercel.app/?tag=빈고송년회2026`
- 행사장 화면도 `https://commoners-eight.vercel.app/stats?tag=빈고송년회2026` 처럼 태그를 붙여 띄우면 그 행사만 보입니다.
- 한 번 쓴 태그는 그 기기에 기억되어 다시 검사할 때 자동으로 채워집니다.
- 태그는 공개 집계의 선택 목록에 보입니다. 태그 없이 저장된 결과는 '모든 행사'에만 들어갑니다.

## 운영진 화면 로그인이 안 될 때

운영진 화면 아래에 이유가 표시됩니다.

| 표시 | 해결 |
| --- | --- |
| 서버에 관리자 키가 없어요 | Settings → Environment Variables에 `COMMONER_ADMIN_KEY`가 **Production** 환경에 있는지 확인하고 Redeploy |
| 서버의 관리자 키가 너무 짧아요 | 키를 12자 이상으로 바꾸고 Redeploy |
| 관리자 키가 맞지 않아요 | 환경 변수 값과 입력한 키가 같은지 확인. 값을 바꿨다면 Redeploy 했는지 확인 |
| 데이터베이스가 연결되지 않았어요 | Storage 탭에서 Neon을 이 프로젝트에 연결하고 Redeploy |

환경 변수를 추가·변경한 뒤에는 꼭 **Deployments → 최근 배포 ⋯ → Redeploy** 를 해야 반영됩니다. 키 앞뒤 공백은 무시합니다.

## 운영 메모

- 무료 한도: Vercel Hobby는 개인·비영리 용도, Neon Free는 저장 용량 0.5GB 수준으로 행사 집계에는 충분합니다. 오래 쓰지 않으면 Neon DB가 잠들었다가 첫 요청 때 1~2초 늦게 깨어납니다.
- 관리자 키를 바꾸려면 환경 변수 값을 바꾼 뒤 Redeploy 합니다.
- 행사 안내에 보관 기한과 삭제 요청 연락처를 적고, 기한이 지나면 운영진 화면에서 기록을 지우거나 Neon 콘솔(Storage 탭 → Open in Neon)에서 `DELETE FROM results;` 를 실행합니다. 행사별로 기록을 나누려면 행사마다 Vercel 프로젝트와 DB를 따로 만드세요.
- 문항별 답변은 기기에서 채점하며 서버로 보내지 않습니다.

## 개발

```bash
npm install
npm test
```

테스트는 Neon 대신 메모리 안의 Postgres(PGlite)로 API 저장·중복·집계·삭제·입력 검사·관리자 키를 확인합니다.

Python만으로 로컬에서 띄우려면 `local/server.py` 를 씁니다(SQLite 사용).

```powershell
$env:COMMONER_ADMIN_KEY = python -c "import secrets; print(secrets.token_urlsafe(32))"
$env:COMMONER_ADMIN_KEY
python local/server.py
```

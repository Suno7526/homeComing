# 공고 수집 파이프라인 (M2)

마이홈포털 API(임대·분양), LH API 3종(목록·상세·공급), 청약홈 분양정보 API(공공지원민간임대·민간임대), 서울 청년안심주택 게시판(soco), GH 청약·임대센터 게시판(apply.gh.or.kr), SH 모집공고 게시판(i-sh.co.kr)에서 공고를 받아 Supabase에 저장한다. 청약홈·soco·GH·SH는 zip9home 수집기를 옮기면서 보완했다([zip9home-review.md](zip9home-review.md)).

## 구조

```
pg_cron (4시간마다, KST 01·05·09·13·17·21시 10분)
  └─ private.trigger_ingest()          Vault의 URL·키로 pg_net POST
       └─ Edge Function  ingest        supabase/functions/ingest/index.ts
            └─ runIngest()             supabase/functions/_shared/ingest/pipeline.ts
                 ├─ 마이홈 임대·분양 목록     myhome.ts
                 ├─ LH 목록 (05·06·13·39)   lh.ts
                 ├─ LH 상세·공급 (예산 안에서)
                 ├─ 합치기·정정 연결         merge.ts
                 ├─ 청약홈 임대 2종          applyhome.ts   (source 'applyhome')
                 ├─ 청년안심주택 목록 2쪽     soco.ts        (source 'seoul_youth', 별도 호출기: 2초 간격·식별 UA)
                 ├─ GH 임대주택·매입임대 목록 각 2쪽 + 상세 회차당 10건   gh.ts   (source 'gh', 같은 게시판 호출기)
                 ├─ SH 모집공고 목록 2쪽 + 상세 회차당 8건                sh.ts   (source 'sh', 같은 게시판 호출기)
                 ├─ 공고마다 RPC ingest_upsert_notice(jsonb)   migrations/…000300_ingest.sql
                 │    └─ 바뀐 공고는 자격 조건도 RPC ingest_set_eligibility(jsonb)   …000800_eligibility_groups.sql
pg_cron (매시 40분)
  └─ private.trigger_ingest_pdf() → Edge Function  ingest-pdf   supabase/functions/ingest-pdf/index.ts
       └─ runGhPdf()  GH 공고문 PDF 1건, 앞 16쪽 → 자격 조건 (apply-cdn.gh.or.kr만, 15MB 상한, 파일·글자는 저장 안 함)
```

- `_shared/ingest/`는 Deno·Node 양쪽에서 도는 순수 TS다. 테스트는 Jest(`npm test`), 실제 응답 샘플은 `fixtures/`.
- 실행 기록은 `ingest_runs`(서버 전용)에 남는다. 상태: `ok` / `partial`(소스 일부 실패) / `failed`.

## 규칙

| 항목 | 내용 |
| --- | --- |
| 공고 키 | LH 공고는 마이홈에서 왔든 LH에서 왔든 `lh:PAN_ID`. 그 밖은 `myhome:rent:<pblancId>` 식 |
| 합치기 | 같은 LH 공고는 LH 값을 쓰고 빈 칸만 마이홈으로 채운다 |
| 덮어쓰기 방지 | 저장된 것보다 덜 완전한 데이터(`providers`가 부분집합이 아님)는 건너뛴다 (`skipped_less_complete`) |
| 변경 감지 | `raw`를 뺀 내용의 SHA-256(`content_hash`)이 같으면 `unchanged` |
| 회차 | (종류, 라벨)로 같은 행을 갱신한다. 예약 푸시가 회차를 참조하므로 지우고 다시 넣지 않는다 |
| 일정 변경 기록 | 있던 **접수** 일정이 바뀐 경우만 `notice_schedule_changes`에 남긴다 (M7 푸시 재계산 근거) |
| 정정공고 | 제목이 `[정정공고]`로 시작하면 정정. 마이홈 `beforePblancId` 또는 같은 제목의 원공고에 `previous_notice_id`로 잇는다. LH `PAN_SS='정정공고중'`은 정정된 **원공고**에 붙는 값이라, 제목이 같은 다음 정정공고에 잇는다(`lhCorrections`) |
| LH 접수 일정 없음 | 목록 `CLSG_DT`를 마감으로 쓴다(시작일은 비움). 마감일 전에 '접수마감'이면 응답 받은 날로 끝낸다. 마감 3일 안의 접수마감 공고는 상세를 한 번 더 받는다 |
| LH 발표일 없음 | 상세 안내 글의 기간 문구를 날짜 없는 발표 회차 `raw_text`에 둔다(`lhWinnerNote`) |
| 날짜 | 모두 KST(+09:00). 시작은 00:00, 끝은 23:59:59. LH 신청일시(`ACP_DTTM`)에 시각이 있으면 그 시각. `9999.12.31`은 미정(null) |
| 금액 | 원 단위. "공고문 참조"는 `amount_note` |
| 청약홈 | 공공지원민간임대 전부 + 도시형·오피스텔 목록 중 `민간임대`만. 키 `HOUSE_MANAGE_NO/PBLANC_NO`. 접수·당첨자 발표·계약을 회차로 |
| GH | 키 `sr7150-<pbancNo>`(임대주택)·`sr7155-<pbancNo>`(매입임대). 목록에서 유형·지역·게시일·마감일·상태, 상세에서 공급일정(온라인·현장접수, 서류제출대상자 발표, 서류제출, 당첨자 발표, 계약)을 시각까지, 주택형 표, 단지 지구명·소재지, 접수처 전화·소재지, 첨부 링크. 공급일정이 없는 매입임대는 본문 "□ 접수기간 ○ 순위별"을 합쳐 접수 범위로. 상세는 아직 없는 공고 → 마감 전 공고 순으로 회차당 10건(`ingest_gh_detailed_ids`). 제목에 매각·분양(분양전환 제외)이 있으면 `sale`. 첨부 파일은 내려받지 않는다. gh.or.kr 본사 사이트는 robots `Disallow: /`라 읽지 않는다 |
| SH | 키 = 게시글 `seq`. 목록(제목·담당부서·등록일)에서 당첨자·예비자 발표, 서류심사대상자 발표, 접수 결과, 임대상가, 일정 연기 안내는 거른다("…결과 및 2순위 청약접수 안내"는 남김). 상세 본문의 "■/□ 항목 : 값"과 "○ 줄"에서 접수(인터넷·방문 등 날짜가 다르면 이름 붙은 회차), 서류심사대상자 발표, 서류제출, 당첨자·예비입주자 발표, 계약을 시각까지("10 시", "오후 2시", "…까지") 읽는다. 끝 연도 오기("2026. 11. 30. ~ 2025. 12. 04.")는 시작 연도로 고친다. 제목의 공고일은 읽지 않는다. 자치구는 제목·공급위치에 **한 구만** 나올 때만. 공급 호수, 문의처(없으면 담당부서·전화번호), 첨부 이름과 미리보기 링크. 상세는 아직 없는 공고 → 최근 7일 안 공고 순으로 회차당 8건(`ingest_sh_detailed_ids`). "토지임대부 분양주택"은 `sale` |
| 자격 조건 | 공고 × 계층으로 `notice_eligibility`에. 유형 기준 → SH 본문 → GH 공고문 PDF 순으로 자세해진다. LH 첨부는 robots `Disallow`라 받지 않는다. 자세한 규칙은 [eligibility.md](eligibility.md) |
| 청년안심주택 | 키 `boardId`. 본문 "■항목 : 값"에서 단지·주소·금회 세대수·접수/서류 발표/서류 제출/계약 일정(시각 포함)을 읽고 **본문은 저장하지 않는다**. 본문에 일정이 없으면 목록의 청약신청일(`optn4`)로 접수 시작만 채운다. 구는 주소, 없으면 `gubunCd`(가나다순) |

## 호출량과 실행 시간 (2026-12-19 로컬 실측)

- 한 회차: 마이홈 약 3회 + LH 목록 약 6회 + 상세·공급 최대 120회(공고 60개). data.go.kr 응답이 호출당 약 1초라 상세는 3개씩 동시에 받는다.
- 소요 66~84초. 호스팅 Edge Function 실행 제한(150초)에 맞춰 상세 호출은 시작 후 90초에서 멈추고 나머지는 다음 회차로 미룬다(`detail_deferred`).
- 우선순위: 상세가 없는 공고 → 접수 마감 전 공고. 마감됐고 상세가 있는 공고는 다시 받지 않는다.
- 하루 6회 기준: 마이홈 약 18회/일(한도 1,000), LH 약 760회/일(한도 10,000), 청약홈 약 24회/일, soco 12회/일(목록 2쪽).
- 청약홈·soco 추가 후 첫 회차(상세 예산 60): 31초, 572건 저장(청약홈 277·청년안심주택 30). 다시 돌리면 바뀐 것만 `updated`.
- GH 추가 후 기본 설정 한 회차(LH 상세 60건 + GH 상세 10건): 89초, 147회 호출, 오류 0. LH 상세는 75초, 게시판 상세는 115초에서 끊고 다음 회차로 미룬다.
- GH를 처음 채울 때는 `{"gh_pages": 30, "gh_detail_budget": 40}`을 몇 번 나눠 실행.
- SH 추가 후(상세 예산을 30으로 크게 준 시험 회차): 목록 3쪽 30건 중 모집공고 25건, 상세 21건, 127초. 상세를 받은 21건 중 19건에 접수 시작일. SH 서버는 가끔 느리거나 502를 돌려줘(같은 날 오전·오후 각각 관측) 상세 2건이 20초 시간 초과 → `partial`, 다음 회차에 다시 받는다. 기본값(상세 8건)이면 약 20초 늘어난다.
- SH를 처음 채울 때는 `{"sh_pages": 50, "sh_detail_budget": 40}`을 몇 번 나눠 실행 (총 약 47쪽).
- 청년안심주택을 처음 채울 때만 body에 `{"soco_pages": 60}`(약 600건, 2분 이상 걸릴 수 있어 여러 번 나눠 실행). 끄려면 `{"boards": false}`·`{"applyhome": false}`.
- GH 공고문 PDF는 별도 함수 `ingest-pdf`(body `{"limit": 1~3}`, 기본 1). 마지막 단계에서 위치가 빈 공고의 주택목록 엑셀·공고문 PDF로 단지 시군구를 읽는다(`area_limit` 0~5, 기본 1, `notice_file_areas`). 그다음 당첨자 발표 회차가 없는 청년안심주택·GH·지방공사 공고문에서 발표 일시를 읽는다(`winner_limit` 0~5, 기본 1, 앞 40쪽, `notice_pdf_schedule`). 접수 마감일보다 앞선 날짜는 저장하지 않는다(`ingest_save_winner_at`).

## 로컬 실행

```powershell
npx supabase start
npx supabase functions serve --env-file <DATA_GO_KR_KEY 한 줄만 든 파일>
```

다른 터미널에서 (`supabase status -o env`의 `API_URL`, `SERVICE_ROLE_KEY`):

```powershell
curl.exe -X POST "$API_URL/functions/v1/ingest" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H "Content-Type: application/json" -d "{}"
```

본문 옵션: `{"detail_budget": 0~400, "lh_types": ["06"]}`.

## 배포 (사용자 확인 후)

**2026-12-22 첫 배포**: Supabase `jibalim`(서울)에 마이그레이션 37개와 함수 5개를 올렸다. CLI 3.7은 기본 대상이 로컬이라 `--remote`를 붙인다(`db push --remote`, `functions deploy --remote --use-api`). 아래 2·4번 키 등록은 사용자가 `node scripts/prod-secrets.mjs`로 한 번에 한다. 앱의 익명 로그인을 쓰려면 대시보드에서 Anonymous sign-ins를 켠다.

1. `npx supabase link --project-ref <ref>` → `npx supabase db push`
2. `npx supabase secrets set DATA_GO_KR_KEY=<인증키>` (Encoding·Decoding 키 모두 가능)
3. `npx supabase functions deploy ingest` · `npx supabase functions deploy ingest-pdf`
4. SQL 편집기에서 Vault 등록 (값은 채팅·파일에 남기지 않는다):
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'ingest_project_url');
   select vault.create_secret('<service_role 키>', 'ingest_service_role_key');
   ```
5. 확인: `select * from public.ingest_runs order by id desc limit 5;`

**운영 키 형식 (2026-12-22)**: 새 프로젝트의 함수는 `SUPABASE_SERVICE_ROLE_KEY`로 새 형식 키(`sb_secret_…`)를 받는다. Vault에 옛 형식 키(JWT)를 넣으면 401이 난다. `prod-secrets.mjs`가 함수의 키 지문과 맞는 키만 넣는다. 새 형식 키는 JWT가 아니라서 `verify_jwt`가 켜진 함수(`ingest-pdf`)는 자동 수집이 부르지 못한다.

**표 권한**: 새 프로젝트는 public 표 권한을 자동으로 주지 않는다. 새 표·뷰를 만들면 앱에 필요한 권한을 마이그레이션에 직접 적는다(서버 역할은 기본으로 받는다). 앱이 upsert하는 표는 UPDATE도 필요하다. `019_grants.test.sql`이 빠진 권한을 잡는다.

**앱 연결**: `apps/mobile/.env.local`이 운영을 가리킨다(로컬용은 `.env.local.bak`). 설치용 APK는 EAS 환경 `preview`의 값을 쓴다: `apps/mobile`에서 `npx eas-cli@latest build -p android --profile preview` (버전을 안 적으면 컴퓨터에 깔린 옛 eas-cli가 돌아 `eas.json`의 `environment`를 거절한다). 구글 지도 키(`GOOGLE_MAPS_ANDROID_KEY`)와 Firebase 설정(`google-services.json` 또는 EAS 파일 변수 `GOOGLE_SERVICES_JSON`)이 있으면 `app.config.js`가 지도·알림을 저절로 켠다.

**APK와 R8**: SDK 58은 릴리스 빌드에서 R8(코드 압축)을 기본으로 켠다. `react-native-maps`가 쓰는 WorkManager의 생성자가 지워져 앱이 켜지자마자 꺼지는 사례가 있어 `expo-build-properties`로 껐다. 다시 켤 때는 실제 폰에서 실행을 확인한다.

## 주택형 표 칸 이름 (2026-12-20)

- GH 상세 주택형 표는 공고마다 칸이 다르다("예비입주자 세대수" 칸이 끼는 공고가 있음). 칸 위치가 아니라 `<th>` 머리 이름(전용면적·금회공급·보증금·월임대료)으로 찾는다.
- LH 공급정보 행은 유형마다 칸 이름이 다르다. 행복·국민임대는 `HTY_NNA·DDO_AR·HSH_CNT·NOW_HSH_CNT·RFE`, 공공임대(리츠)·매입임대는 `HTY_NM("59.0000A"→"59A")·RSDN_DDO_AR·TOT_HSH_CNT·MM_RFE·BZDT_NM`.
- 이미 저장된 공고는 다음 상세 수집 때 고쳐진다 (마감된 공고는 상세를 다시 받지 않으면 그대로).

## 롯데 엘리스 (2026-12-20)

`elyes.ts`. 롯데캐슬 재임대·어바니엘 공실세대·루미니 추가모집 같은 롯데 민간임대. robots.txt `Allow: /`, 게시판 호출기(2초 간격).

- 목록: POST `https://www.elyes.co.kr/post/data/recruit/list` 폼 `i_iNowPageNo`, 한 쪽 10건, 회차마다 3쪽(약 6주). 처음 채울 때 body `{"elyes_pages": 8}` (최대 25).
- id는 글 번호 `nt_idx2`, 원문 링크는 `/post/recruit/detail?i_sNtCode=BHCT&nt_idx=<nt_idx>` (`nt_idx`는 같은 글이면 같은 값).
- **목록 수집은 제목만 쓴다.** 금액·세대수·제목에 없는 접수 기간은 아래 OCR이 채운다.
- 제목에서 단지(`[…]`), 접수 기간을 읽는다: `접수기간: 12/18~12/20`, `모집기간 : 26.11.05~26.11.08`, `접수일시: '26. 12.18(금) 10시~15시`, `접수일 '26.12.15`. 연도가 없으면 게시일 연도(반년 넘게 앞이면 다음 해).
- 기간 없는 글(`공고일:'26.12.17`만 있는 공실세대 글): 게시일부터 열림. 같은 단지의 다음 글(기간 없는 새 모집 글 또는 "접수 현황" 글)이 올라오면 그 전날, 제목에 "마감"이 붙으면 게시일에 끝난 것으로 본다.
- "접수 현황" 글은 결과 안내라 공고로 만들지 않는다. 제목 끝의 "-->마감되었습니다"는 떼고 마감 신호로만 쓴다.
- 지역은 주소를 확인한 단지만 표(`COMPLEX_REGION`)로 붙인다. 모르는 단지는 비운다.
- 출처 enum `elyes` (마이그레이션 `20261220000100_elyes_source.sql`). 앱 배지는 "롯데".

### 롯데 엘리스 OCR (2026-12-21)

공고 본문이 이미지 한두 장이라 Edge Function(CPU 2초)으로는 못 읽는다 → **GitHub Actions**(`.github/workflows/elyes-ocr.yml`, 6시간마다 20분)에서 `scripts/elyes-ocr/run.mjs`가 돈다.

- 대상(`ingest_elyes_ocr_candidates`): 최근 60일 엘리스 공고 중 OCR 성공 기록이 없고 최근 3일 안에 시도하지 않은 것, 한 번에 5건. 시도 기록은 `ingest_pdf_attempts`를 같이 쓴다.
- 상세 페이지 → 본문 `/getFile/` 이미지(서명 주소라 곧 만료, 바로 받는다, 10MB 상한) → `sharp`로 3배 키우고 흑백, **표 테두리(길게 이어진 선)를 지운다**(테두리 때문에 표 숫자를 잘못 읽었다) → Tesseract `kor+eng`를 두 번: `--psm 6`(줄 단위, 주택형 표)와 `--psm 11` TSV(낱말 좌표, 신청기간·발표 칸).
- 글자 → 값(`_shared/ingest/elyes-ocr.ts`, Jest): "임대조건" 표의 타입·보증금("1,000만" 단위 포함)·월 임대료(범위)·세대수(칸 순서를 머리줄로 판단), "계약신청 안내" 표 첫 칸의 신청기간(하루짜리 "09시 ~ 18시", 여러 날 "~ 26.12.20(일) 18시"). 신청기간과 당첨자 발표는 낱말 좌표로 칸을 나눠 읽고(`elyesScheduleCells`), 못 나누면 신청기간만 줄에서 읽는다. 계약체결 칸은 쓰지 않는다. 발표일은 접수 마감일~31일 뒤만 받아 `notice_pdf_schedule`에 둔다. 게시일에서 60일 넘게 떨어진 날짜는 버린다.
- 저장(`ingest_set_elyes_ocr`, 마이그레이션 `20261221000200_elyes_ocr.sql`, `20261222000800_winner_guard.sql`): 주택형을 바꾸고 공고의 최저 보증금·월세·공급 세대를 채운다. 접수 회차는 제목에서 읽은 회차가 있으면 두고, 없거나 게시일로 어림한 회차면 이미지에서 읽은 기간으로 넣는다(`raw_text` "공고 이미지에서 읽음"). 제목 회차와 날짜가 같고 마감 시각만 없으면 시각을 채운다. providers에 `elyes_ocr`을 붙여 이후 목록 값이 덮지 않는다. 타입을 알아볼 수 없으면 "공고문 확인".
- 이미지와 OCR 글자는 저장하지 않는다(러너 임시 폴더에서 지운다).
- 본문 이미지가 없으면 실패로 적고 3일 뒤 다시 읽는다(`elyesImagePaths`, 2026-12-28). 누리집 점검 안내 화면도 200으로 와서, 전에는 "읽었음"으로 적고 다시 읽지 않았다. 실패 이유는 Actions 실행 화면의 경고(`elyes_ocr <글 번호>`)로도 남는다.
- 로컬 실행 (Tesseract와 한국어 데이터 `kor.traineddata` 필요, 꼭 `tessdata_fast`판. `tessdata`판은 글자마다 띄어 써서 표를 못 읽는다):
  `cd scripts/elyes-ocr && npm ci` → 루트에서 `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… TESSERACT=<tesseract 경로> TESSDATA_PREFIX=<kor 데이터 폴더> OCR_LIMIT=12 node scripts/elyes-ocr/run.mjs`
- 2026-12-21 로컬 결과: 최근 공고 11건 모두 표를 읽음(주택형 18줄), 10건 신청기간, 실패 0. 이미지와 대조해 금액·기간 일치 확인. 타입 글자를 잘못 읽은 줄은 "공고문 확인"으로 남는다.
- 운영: 저장소 Secrets `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY`가 있어야 돈다(없으면 건너뛰고 성공으로 끝난다). 2026-12-25부터 운영에서 돌지만, 엘리스는 2026-12-28까지 GitHub에서 읽힌 적이 없다([coverage-audit.md](coverage-audit.md)).

### SH 공고문 OCR (2026-12-22)

SH 첨부 미리보기는 쪽마다 그림이라 글자가 없다 → 같은 워크플로에서 `scripts/elyes-ocr/run-sh.mjs`가 읽는다.

- 대상(`ingest_sh_ocr_candidates`): 최근 60일이거나 접수가 안 끝난 SH 공고의 공고문 PDF, 접수가 안 끝난 것부터 한 번에 2건. 같은 파일을 읽은 기록(`ingest_amount_attempts`)이 있으면 다시 읽지 않는다.
- 미리보기(`htmlConverter.do`) → 이동 주소의 `fn`·`rs` → `<fn>.xml`의 쪽수 → `<fn>.files/<n>.png`. 요청 사이 2초. 앞 24쪽을 읽고, 전세 표가 있는데 자치구를 모르면 단지 위치 표가 끝날 때까지 더 읽는다(최대 70쪽). 공고 하나에 3~5분.
- 글자 → 값(`_shared/ingest/sh-ocr.ts`, Jest): 장기전세는 "계 = 계약금(10%) + 잔금(90%)"이 맞는 줄만 쓰고 면적대마다 가장 낮은·높은 전세금만 남긴다. 월세형은 보증금·월임대료 쌍이고, 검산할 식이 없어 같은 쪽을 네 번 다르게 읽어(`rent.mjs`) 두 번 이상 같은 값만 쓴다(`agreedRentRows`). 재계약 때의 소득 기준은 읽지 않는다. 소득은 처음 나오는 쪽의 가장 넓은 "N% 이하"(맞벌이 가산 제외).
- 보증금은 천 원, 월세는 원인 표 (2026-12-25): 행복주택은 "계 = 계약금 20% + 잔금 80%"와 "최대전환 보증금 = 기준 + 줄어든 월세 × 12 ÷ 6%", 면적은 "전용 + 공용 + 기타 = 합계"로 검산한다. 매입임대 미리내집은 두 소득 구간의 보증금 비율과 월세 비율이 같은지 본다. 검산이 안 된 값은 여섯 번 읽어 세 번 이상 같고 다른 값이 없을 때만 쓴다. 이름 없는 줄이 많으면 가장 낮은·높은 조건만 남긴다. 금액이 뒤쪽 [별표1]에 있다고 하면 24쪽 뒤도 읽는다. 2026년 3차 행복주택·제2차 일반주택형 미리내집의 표 6쪽에서 읽은 값을 원문 그림과 대조해 틀린 값 0.
- 세로로 적힌 자치구 (`district.mjs`, 2026-12-25): 표 맨 왼쪽 칸을 선으로 나누고 글자를 하나씩 떼어 가로로 이어 붙여 읽는다. 일부 구만 저장하면 나머지 구 사람이 공고를 놓치므로, 이어진 쪽의 칸을 모두 알아봤을 때만 쓴다. 행복주택 3차 18곳을 원문과 대조해 모두 맞았고, 두 공고문 120쪽에서 다른 표를 자치구로 잘못 읽은 곳은 없었다.
- 단지별 금액 (`grid.mjs`·`table.mjs`·`sh-table.ts`, 2026-12-25): 표를 선으로 나눠 칸마다 여러 번 읽고, 앞쪽 공급표(자치구·면적)와 별표(이름·전환 금액)를 보증금 순서로 맞춰 합친다. 월세는 전환 금액 식(늘릴 때 연 6%, 줄일 때 연 2.5%)이 맞는 값만 쓴다 — 5를 9로 똑같이 잘못 읽어 여러 번 읽는 것으로는 못 거른다. 한 줄이라도 못 정하면 가장 낮은·높은 조건만 저장한다. 이름은 여섯 번 중 다섯 번 넘게 같을 때만 쓰고 아니면 "양천구 41형"처럼 적는다. 행복주택 3차 69줄의 보증금·월세가 원문과 모두 같음.
- 저장(`ingest_set_sh_ocr`, `20261222001000_sh_ocr.sql`): 숫자와 자치구 이름만. 그림과 글자는 저장하지 않는다.
- 로컬: 엘리스와 같은 환경 변수에 `SH_OCR_LIMIT`.

### 그림 표 OCR: 청년안심주택 (2026-12-22)

임대조건 표만 그림인 공고문(성북펠릭스·세이지움 개봉)은 `scripts/elyes-ocr/run-soco.mjs`가 PDF 쪽을 그림으로 만들어(`pdf.mjs`) 읽는다.

- 대상(`ingest_table_ocr_candidates`): `ingest-pdf`가 글자로 읽었지만 금액이 없는 최근 60일 공고. 시도 기록은 `ingest_ocr_attempts`. 두 쪽을 나란히 모아 찍은 가로 쪽은 반으로 나눠 읽는다.
- 로컬 6건(8줄) 모두 원본 그림과 금액이 같았다.

## 광역 지방공사 임대 게시판 (2026-12-20)

`locorp.ts`. 마이홈 API에 거의 없는 지방공사 임대 공고(국민임대·행복주택·매입임대·영구임대 등). 근거: [coverage-audit.md](coverage-audit.md) "지방공사 임대 공고 점검". 게시판 호출기(2초 간격, 식별 User-Agent).

| 기관 | 목록 | 형식 | 기본 쪽 | 임대 분류 |
| --- | --- | --- | --- | --- |
| 대구도시개발공사 | `dudc.or.kr/ko/page.do?mnu_uid=101&appId=sale&pageNo=N` | HTML | 1 | 분류 칸 "임대" |
| 울산도시공사 | `umca.co.kr/umca/bbs/list.do?bbsId=BBS_0000000000000004` | HTML | 1 | 게시판 전체 |
| 대전도시공사 | `dcco.kr/web/board/list.do?mId=43` | HTML | 1 | "[모집공고][주택임대]" |
| 경상북도개발공사 | `gbdc.co.kr/getBbsArticleList.do` (COLM1_CD=notice_02) | JSON | 1 | COLM1_VAL "임대공고" |
| 경남개발공사 | `gndc.co.kr/getBbsArticleList.do` | JSON | 1 | COLM1_VAL "임대" |
| 충청남도개발공사 | `cndc.kr/bbs/list.do?key=2404080002` (공지사항) | HTML | 3 | 제목 조건만 |
| 인천도시공사(iH) | `ih.co.kr/main/bbs/bbsMsgList.do?cate1=general&bcd=notice&pgdiv=general&listsz=50` (공지사항, 2026-12-21 추가) | HTML(`<li>` 목록) | 1 (50건, 약 5개월) | 분류 "일반임대" |

| 안양도시공사 | `auchome.auc.or.kr/jsp/guser/notice_list.jsp?Noticecategory=01` (청약센터 공고, 2026-12-24 추가) | HTML(`<li>`) | 2 | 게시판 전체 |

- **마이홈·청약홈과 겹치는 공고** (`ingest_link_locorp`, 마이그레이션 `20261224000300`): 수집 끝에 같은 기관·게시일 3일 안·같은 시군구인 임대 공고를 짝짓는다(짝이 둘 이상이면 잇지 않음). 금액이 있는 마이홈·청약홈 공고를 보이고 게시판 공고는 가린다. 접수 회차가 하나면 접수기간은 기관 원문을 쓰고 `notice_round_overrides`에 남겨, 마이홈이 다시 저장돼도 되돌아가지 않는다.
- 전북·강원개발공사는 약관이 상업적 이용을 제한해 직접 읽지 않는다(2026-12-24 제외, 마이그레이션 `20261224000600`). 마이홈·청약홈으로 온 공고만 보인다.
- 요청 간격 2초는 사이트마다 따로 센다(2026-12-24). 기관이 늘어 회차가 실행 한도 150초에 가까워졌기 때문이다.
- 안양은 목록에 게시일이 없어 상세에서 읽고, 글마다 주소가 없어 원문 링크는 청약센터 첫 화면이다.
- 목록의 제목·게시일·원문 링크를 쓴다. 경북·경남 JSON의 담당자 이름(`CPDS_NAME`)은 읽지 않는다. 금액·세대수는 비운다.
- **접수 기간(상세 본문)**: 본문에 기간을 적는 대구·경북·경남만 상세를 읽는다(회차당 6건, 아직 안 읽은 최근 모집 글부터, body `locorp_detail_budget` 최대 30). 라벨(인터넷·현장·방문·우편·신청접수, 접수·신청·모집기간, 접수일시) 뒤 400자 안의 첫 "시작 ~ 끝" 날짜 쌍을 `parseSocoRange`로 읽어 접수 회차를 만든다. 경남 일정표처럼 끝이 없는 날짜(공고 게시일)는 건너뛴다. 본문은 저장하지 않는다.
- 읽은 글은 providers에 `locorp_detail`을 붙여 다시 요청하지 않는다(`ingest_locorp_detailed_ids`, 마이그레이션 `20261220001000_locorp_detail.sql`). 다음 회차의 목록만 있는 공고는 덜 완전해서 저장된 회차를 덮지 않는다. 본문에 기간이 없으면(첨부에만 있음) `tbd` 그대로.
- **첨부 공고문 PDF (울산·대전)**: 상세 본문이 "붙임 참고"뿐이라 상세에서 첨부 링크만 얻는다(울산 `/umca/bbs/FileDown.do?bbsId&atchFileId&fileSn`, 대전 `/web/board/download.do?mId&brdIdx&fidx`). ingest-pdf가 GH 다음에 한 건씩(body `locorp_limit` 0~3, 기본 1) 받아 같은 라벨 규칙으로 접수 기간을 읽고(`runLocorpPdf`), 자격 조건도 PDF 기준으로 바꾼다.
  - 대상(`ingest_locorp_pdf_candidates`): 최근 60일, 접수 회차 없음, 이름에 "공고"가 있고 붙임서류·서식·평면·배치도 등이 아닌 PDF, 아직 성공한 적 없고 최근 7일 안에 시도하지 않은 것. 받기 전에 실패로 먼저 적는다(GH와 같음).
  - 저장(`ingest_set_locorp_period`, 마이그레이션 `20261220001100_locorp_pdf.sql`): 접수 회차를 넣고 `schedule_kind = fixed`, providers에 `locorp_pdf`를 붙여 이후 목록 회차가 덮지 않게 한다. PDF와 글자는 저장하지 않는다.
  - 날짜 쌍 거르기: 120일이 넘거나 기준일(상세는 게시일, PDF는 오늘)에서 200일 넘게 떨어지면 접수 기간이 아니다(예: 청년 나이 기준 "1987.12.04 ~ 2007.12.03 출생자"). "09(수). ~"처럼 요일 뒤 점은 뗀다.
  - 받는 호스트: `BYTE_HOSTS`에 `www.umca.co.kr`(robots Allow: /)·`www.dcco.kr`(robots 없음)를 더했다.
- **인천(iH)**: robots.txt `*` Allow: /(Googlebot만 게시판 금지). 본문은 "붙임 참고"뿐이고, 첨부가 여러 개면 목록에는 압축 받기만 있어 상세에서 파일별 링크(`bbsMsgFileDown.do?bcd=notice&msg_seq&fileno`)를 얻는다. 공고문 PDF는 울산·대전과 같이 ingest-pdf가 읽는다. 단지마다 공고문 PDF가 따로 있어도 일정이 같아 첫 파일만 읽는다. 공고문이 hwp뿐인 글은 `tbd`.
  - 마이그레이션 `20261221000100_locorp_pdf_ih.sql`: iH 공고문 이름이 "붙임1._…모집공고문.pdf"라, 후보에서 거르는 말을 "붙임"에서 "붙임서류"로 좁혔다.
- 충남은 첨부 링크가 세션에 묶여 직접 요청하면 "잘못된 접근"이라 받지 않는다 → `tbd`.
- 끝내 기간을 못 찾은 `tbd` 공고는 게시 후 60일이 지나면 앱(목록·추천·지도)에서 보이지 않는다 (`packages/shared` `openNoticesFilter`). DB에서는 지우지 않는다.
- 모집 글만: 제목에 "모집"과 주택 낱말이 있고, 결과·발표·당첨·명단·선정·추첨·상가·임차인·입찰·사업자·용지·종료·마감·공지·외국인이 없는 글. 집을 사들이는 "기존주택 매입 공고"는 "모집"이 없어 빠진다.
- 지역: 시·도는 기관으로, 도 단위 공사는 제목(경남은 지역 칸도)에서 시·군을 찾는다. 광역시 공사의 구는 비운다.
- id는 `<기관>-<글 번호>` (예: `daegu-9089`). 처음 채울 때 body `{"locorp_pages": 3}` (최대 10).
- 기관 하나가 실패해도 나머지는 읽고 회차는 `partial`. 출처 enum `locorp` (마이그레이션 `20261220000900_locorp_source.sql`). 앱 배지는 기관 줄임 이름(대구도개공·울산도시공사·대전도시공사·경북개발공사·경남개발공사·충남개발공사·iH).
- **넣지 않은 곳**: 부산도시공사(식별 User-Agent에 403 — 우회하지 않는다), 광주도시공사(robots가 게시판을 막는 취지), 전남개발공사(접속 차단), 충북개발공사(검색엔진에 게시판 경로 금지), 광명도시공사(약관이 승낙 없는 정보 제공을 금지).

## 청약홈 공공분양 (2026-12-20)

`applyhome-sale.ts`. LH API에 없는 공공 공급을 청약홈에서 채운다.

- 받는 목록: APT 분양(`getAPTLttotPblancDetail`) + 주택형(`getAPTLttotPblancMdl`), 무순위·재공급(`getRemndrLttotPblancDetail`), 임의공급(`getOPTLttotPblancDetail`). 기간은 LH와 같다(`lhDaysBack`, 기본 90일), 모집공고일 기준.
- 고르는 기준: 사업주체가 LH·주택도시공사·도시공사·개발공사이거나, APT에서 주택 구분이 **국민**(공공택지 민간참여 포함). 민간 사업주체의 민영 분양·무순위는 받지 않는다.
- 분류: 10년 공공임대 등 `RENT_SECD`≠0(분양전환 가능임대)은 임대, 나머지는 분양. 공급 유형은 공공분양 / 신혼희망타운 / 민영 분양(공공 사업주체) / 무순위 구분 이름 / 임의공급.
- 회차: 특별공급, 1순위, 2순위(해당·기타 지역 날짜를 합쳐 처음~끝), 당첨자 발표, 계약. 무순위·임의공급은 일반 접수 기간.
- 분양가: 주택형별 `LTTOT_TOP_AMOUNT`(만 원, 최고가)를 원으로.
- **LH 중복**: 사업주체가 LH 하나뿐인 공고는 LH API에도 있으므로, 이번 회차 LH 목록과 제목 키(정정 표시·괄호·공백·지구/블록 제거 후 앞 6글자)가 겹치면 뺀다. LH 목록을 못 받은 회차엔 LH 단독 공고를 모두 뺀다. LH와 민간 건설사가 함께 사업주체인 단지(예: 힐스테이트 고덕엘리스트)는 LH API에 없어 그대로 받는다.
- 날짜 꼴: 임의공급 API만 `20261111` 꼴이라 조건 값도 그 꼴로 보낸다.
- 끄기: body `{"applyhome": false}`이면 함께 꺼진다. 옵션 `applyhomeSale: false`.

## 누락 점검

`npm run audit:coverage -- --days 28` — 기관 게시판·청약홈 원본을 다시 읽어 DB와 대조한다 (읽기 전용). 방법과 결과는 [coverage-audit.md](coverage-audit.md).

## 남은 일

- 분양(05) 공급정보 API의 금액 필드는 아직 실측하지 못했다. 현재 `sale_price`는 비워 둔다.
- 마이홈 코드표(xlsx) 정리(`docs/codes/`)는 지역 필터에 코드가 필요해지면 한다. 지금은 응답의 시도·시군구 이름을 쓴다.
- LH 목록은 게시 400일 전부터 묻는다(전에는 90일). 다만 LH API가 접수 끝난 공고를 두 달쯤만 돌려줘, 90일과 400일의 건수가 같았다(2026-12-22) → 늦게 끝나는 선착순 공고의 마감을 놓치지 않으면서 호출은 늘지 않는다.
- 원공고가 수집 기간 밖이면 정정공고가 원공고에 이어지지 않는다.
- 청약홈 ↔ 청년안심주택 중복: 2026-12-19 실측에서 겹침 0건(청년안심주택 150건, 2026-07-30~12-19 / 같은 기간 청약홈 서울 공공지원민간임대 1건). 청년안심주택 민간임대(최초·추가 모집)는 soco에만 올라온다. 겹침이 생기는지는 아래 쿼리로 가끔 확인하고, 생기면 그때 합친다.

  ```sql
  select s.source_notice_id, s.title, a.source_notice_id, a.title
  from notices s join notice_units su on su.notice_id = s.id,
       notices a
  where s.source = 'seoul_youth' and a.source = 'applyhome' and a.region_sido like '서울%'
    and replace(a.title, ' ', '') like '%' || replace(su.complex_name, ' ', '') || '%';
  ```
- GH·LH처럼 상세까지 저장된 공고는 목록만 받은 회차에서 `skipped_less_complete`가 되어 목록의 상태 변화(공고중→접수마감)가 바로 반영되지 않는다. 상세를 다시 받을 때 반영된다 (마감 전 공고는 우선 재조회).
- GH 매입임대(sr7155) 일부(창업특화 등)는 본문에 날짜가 없어 일정이 비어 있다 → 첨부 PDF 읽기는 보류.
- SH 상세를 이미 받은 공고는 파서를 고쳐도 다시 읽지 않는다(최근 7일 공고만 재조회). 파서를 크게 고치면 해당 공고의 `providers`에서 `sh_detail`을 빼거나 한 번 다시 채운다.
- SH 309467(장기전세 51차) 접수가 "09:00 ~ 09:00"으로 읽혔다. 서버 502로 원문 확인을 못 했다 → 다음에 확인.
- 청약홈 주택형(`…Mdl` 오퍼레이션)의 전용면적은 아직 받지 않는다.
- 2026-12-20 로컬 실행 중 SH 사이트가 모든 요청을 `/error/infomation.html`로 돌려 목록 파싱 오류가 한 번 났다(점검으로 보임). 다음 회차에는 정상이었다.
- 앱 목록은 정정된 원공고(다른 공고의 `previous_notice_id`로 참조되는 공고)를 숨겨야 한다 → M5b 목록 쿼리.

## 공고문 PDF 금액표 (2026-12-21)

- `ingest-pdf`가 GH·지방공사 일정 읽기 다음에 금액이 없는 청년안심주택·GH·지방공사 공고의 공고문 PDF를 받아 금액표를 읽는다(`runAmountPdf`, body `amount_limit` 0~5, 기본 1 — PDF 여러 개를 한 번에 읽으면 로컬 CPU 한도에 걸렸다).
- 대상·저장: `ingest_amount_pdf_candidates` → `ingest_set_pdf_amounts` (`20261222000200_pdf_amounts.sql`). 숫자만 `notice_pdf_amounts`에 둔다. 받기 전에 `ingest_amount_attempts`에 실패로 표시하고, 읽으면 성공으로 바꾼다 → 표를 못 찾은 PDF도 다시 받지 않는다.
- 청년안심주택 공고문 주소: `https://soco.seoul.go.kr/coHouse/cmmn/file/fileDown.do?atchFileId=<raw.soco.atchFileId>&fileSn=1` (첫 첨부). `soco.seoul.go.kr`는 바이트 받기 허용 호스트.
- `ingest_upsert_notice`가 주택형·금액을 통째로 바꿔 쓰므로 PDF 금액은 별도 표에 두고, `notice_cards`가 주택형 금액이 없을 때만 PDF 금액으로 범위를 채운다. 상세 화면은 주택형이 없을 때 "공고문 PDF에서 읽은 기준 금액" 줄을 보여 준다.
- 표 꼴 두 가지: (1) 청년안심주택 "(단위 : 만 원|천원|원)" 다음 줄들 끝에 보증금·임대료 쌍(비율별 여러 쌍), (2) GH·지방공사 "임대조건" 아래 "임대보증금(원)" 머리 — 계약금·잔금 칸이 있으면 첫 큰 수가 보증금, 마지막이 월세.

- 공고문에 금액이 없으면 주택목록 엑셀(`list_url`)에서 읽고, 모집 세대수도 함께 읽어 `notice_pdf_supply`에 둔다 (`pdf-supply.ts`, `20261222000900_pdf_supply.sql`).

## LH·SH 접수 결과 → 지난 회차 경쟁률 (2026-12-24)

기획은 [win-odds.md](win-odds.md). 표는 `past_rounds`(회차)·`past_results`(집 × 평형 × 대상, 숫자만).

- LH 건설임대: `runLhScores` (`lh-score.ts`, API 15160376)가 시도별 최근 2년의 경쟁률·합격선을 받는다. 시도마다 하루 한 번, `ingest-pdf` body `lh_score_limit` 0~20(기본 2, 전국 15곳 약 11초). 한 주택형의 우선 → 일반 → 예비 줄은 떨어진 사람이 다시 들어가 있어 모집만 더하고 신청은 가장 큰 줄을 쓴다. 신청이 모두 0인 공고(집계 전)와 접수 중인 공고는 저장하지 않는다. 합격자의 나이·전입일자는 저장하지 않는다.
- LH 매입임대: `runLhDemand` (`lh-demand.ts`)가 공고 상세 화면의 신청 현황 표를 읽는다. `ingest-pdf` body `lh_demand_limit` 0~10(기본 2). 화면이 느려(수십 초) 한 번에 조금씩 한다. 첨부는 robots.txt 금지라 읽지 않는다. 접수가 끝난 뒤 받은 값만 최종(`final`)이고 다른 공고의 지난 회차로 쓴다.
- 실측 (2026-12-23): 매입임대 공고 38건 중 25건에 표가 있다. 일반·고령자·다자녀는 표가 비어 있다.
- SH: 결과 게시물이 그림이라 `data/competition/<회차>.tsv`로 옮겨 적고 `node scripts/seed-past-results.mjs`로 합계·경쟁률을 검산한 뒤 SQL을 만든다. 새 회차는 새 마이그레이션으로 넣는다.
- 읽기: 상세는 `notice_past_results(공고 id)`, 카드는 `notice_chances`. 앱은 앞의 함수가 없는 서버에서는 `notice_chance` 값으로 대신한다.

## 청약홈 경쟁률 (2026-12-21)

목록 카드는 `notice_chances(uuid[])`(최대 100개)로 한 번에 읽는다. 1.5초 안에 안 오면 카드부터 보여 준다.

- `ingest-pdf`가 PDF보다 먼저(CPU를 쓰지 않으니) 접수가 끝난 청약홈 공고의 경쟁률을 받는다: `runCompetition` (`competition.ts`), body `competition_limit` 0~40(기본 20), 40초 안. `DATA_GO_KR_KEY`가 없으면 건너뛴다. 인증키 오류가 나면 그 회차는 바로 멈춘다.
- 실측 (2026-12-21): `cond[HOUSE_MANAGE_NO::EQ]`·`cond[PBLANC_NO::EQ]`가 모든 오퍼레이션에서 서버 쪽으로 걸러진다. 미달은 `"(△21)"`(공급보다 21 적음), 공급 세대 수는 숫자·접수 건수는 글자, APT 가점 없음은 -1. 공공지원민간임대는 없는 특별공급도 공급 0·접수 0 줄로 와서 뺀다. 인증키는 .env의 인코딩된 키를 주소에 그대로 붙인다(다시 인코딩하면 "등록되지 않은 인증키").
- 대상 `ingest_competition_candidates`: 청약홈 공고 중 접수 마감 1일~2년. 처음 묻는 것·최근 마감 먼저. 값이 비면 3일마다 최대 6번, 값을 받은 공고는 마감 45일 안에 한 번 더(접수 건수 정정). 시도는 `ingest_competition_attempts`.
- 저장 `ingest_set_competition` → `notice_competition` (주택형 × 공급유형 × 거주지역 × 순위, 숫자만).
- 계산 `notice_chance(공고 id)` (anon 실행 가능): 그 공고에 자료가 있으면 실제 결과(self), 없으면 같은 묶음(공공지원·민간임대 / 공공분양·신혼희망타운) 같은 시군구의 지난 2년 공고 3건 이상(아니면 같은 시도)의 공고별 경쟁률 중앙값. 경쟁률 = 접수 건수 ÷ 공급 세대 수, APT는 1순위만.
- 앱 카드 `@homecoming/reco` `estimateChance`: 사용자 나이·혼인으로 공급유형을 골라 "지난 경쟁률 9.3:1"(1:1 미만이면 "지난 회차 미달")을 보여 준다. 상세는 `estimateOdds`.
- 2026-12-21 로컬 확인은 가짜 경쟁률(4건)로 함수·화면만 봤고 지웠다. 실제 값은 인증키 등록 뒤 확인.

### 단지 짝짓기 (LH ↔ 마이홈)

같은 공고라도 두 곳이 단지 이름을 다르게 적는다 (`서울양원 S1BL 행복주택` / `서울양원S1BL`). `merge.ts`의 `pairUnits`가 유형 이름·괄호·띄어쓰기를 뗀 이름으로 가장 닮은 것끼리 짝지어 단지별 금액·세대수를 채운다. 똑같이 닮은 후보가 둘이면 비워 둔다. 단지 금액을 모르는 상세 화면은 공고 전체 금액을 그렇다고 밝혀 보여 준다.

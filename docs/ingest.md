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
| 정정공고 | 제목이 `[정정공고]`로 시작하면 정정. 마이홈 `beforePblancId` 또는 같은 제목의 원공고에 `previous_notice_id`로 잇는다. LH `PAN_SS='정정공고중'`은 정정된 **원공고**에 붙는 값이다 |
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
- GH 공고문 PDF는 별도 함수 `ingest-pdf`(body `{"limit": 1~3}`, 기본 1).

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

1. `npx supabase link --project-ref <ref>` → `npx supabase db push`
2. `npx supabase secrets set DATA_GO_KR_KEY=<인증키>` (Encoding·Decoding 키 모두 가능)
3. `npx supabase functions deploy ingest` · `npx supabase functions deploy ingest-pdf`
4. SQL 편집기에서 Vault 등록 (값은 채팅·파일에 남기지 않는다):
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'ingest_project_url');
   select vault.create_secret('<service_role 키>', 'ingest_service_role_key');
   ```
5. 확인: `select * from public.ingest_runs order by id desc limit 5;`

## 남은 일

- 분양(05) 공급정보 API의 금액 필드는 아직 실측하지 못했다. 현재 `sale_price`는 비워 둔다.
- 마이홈 코드표(xlsx) 정리(`docs/codes/`)는 지역 필터에 코드가 필요해지면 한다. 지금은 응답의 시도·시군구 이름을 쓴다.
- 원공고가 수집 기간(게시 90일) 밖이면 정정공고가 원공고에 이어지지 않는다.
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

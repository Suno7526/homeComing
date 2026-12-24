# 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

- 작성일: 2026-12-19 / 근거: [claude-code-prompt.md](../claude-code-prompt.md), [benchmark.md](benchmark.md), [data-sources.md](data-sources.md) (7절 실측 결과 우선)
- 상태: **승인 대기**
- 전체 복잡도: **High** (마일스톤 대부분은 Medium)

## 1. 요구사항 재정리

> **제품 핵심 원칙 (2026-12-21 사용자 명시, [CLAUDE.md](../CLAUDE.md))**
> 1. 공고 데이터를 최대한 추출해 일자·금액·위치·신청 가능 여부·당첨 가능성을 계산해 제공한다.
> 2. 지금 수집하는 기관 밖의 공고 출처도 매일 확인해 놓치는 공고가 없게 수집 목록에 추가한다.

1. 마이홈 API와 LH API 3종(목록·상세·공급정보)으로 전국 공공주택 공고를 수집해 정규화한다.
2. Expo 앱에서 목록·필터·정렬·지도·캘린더·상세·관심·비교를 제공한다. 디자인은 새로 만들고 벤치마크를 복제하지 않는다.
3. 사용자 프로필(선택 입력, 소득·자산은 구간)로 **자격 판정 → 점수 → 행동 기반 보정** 순서로 추천한다.
4. 사용자가 공고별 "알림 받기"를 켜면 D-3/D-1/당일/마감 전 중 고른 시점에 Expo 푸시를 보낸다. 야간(21–08시 KST)에는 보내지 않는다.
5. **SH·GH·서울 청년안심주택**: 공식 API가 없으므로 **기관 공식 게시판을 저빈도로 수집**한다(마일스톤 M2b). robots.txt·약관 검토를 먼저 하고, 허용 범위 안에서 하루 몇 회 이하로 수집한다. 수집률이 많이 낮으면 공공데이터포털 '데이터 제공신청'([초안](data-offer-requests.md))을 추가로 진행한다.
6. **범위 밖**: 사전청약, 토지·상가 공고(LH 유형 01·22)

## 2. 코드 패턴 근거

저장소에는 아직 애플리케이션 코드가 없다 (`scripts/probe-apis.mjs` 점검 스크립트뿐). 따를 기존 패턴이 없으므로 M0에서 아래 규칙을 정해 `CLAUDE.md`에 기록한다.

| 항목 | 정할 규칙 |
|---|---|
| 이름 | 파일 kebab-case, React 컴포넌트 PascalCase, DB snake_case |
| 오류 | 어댑터는 `Result<T, IngestError>`를 반환하고, Edge Function은 구조화 로그 후 실패 건만 건너뛴다 |
| 로깅 | JSON 한 줄 로그 `{fn, source, level, msg, count}`. 인증키·개인정보는 기록하지 않는다 |
| 데이터 접근 | 앱은 Supabase JS + TanStack Query, 서버는 SQL 함수 / Edge Function |
| 테스트 | Jest, `*.test.ts`는 코드 옆에 둔다. API 샘플은 `fixtures/*.json`을 쓴다 |

## 3. 아키텍처 개요

```
data.go.kr ──pg_cron──▶ Edge: ingest-myhome ─┐
             (06/12/18/23시) Edge: ingest-lh ─┼─▶ notices / notice_units / notice_rounds / notice_files
                                              │        └─ 변경 감지 → notice_schedule_changes → 예약 푸시 재계산
                                              └─▶ (M3) Edge: extract-eligibility ← 공고문 PDF(dsAhflInfo)
Expo 앱 ──Supabase(익명 Auth + RLS)──▶ 조회 · 프로필 · 이벤트 · 알림 구독
pg_cron(5분) ─▶ Edge: send-due-pushes ─▶ Expo Push API ─▶ receipts 확인 · 무효 토큰 정리
packages/reco (순수 TS) ── 앱과 Edge Function이 공유
```

정규화 핵심 (data-sources 7절 기준):
- 공고 1 : 단지 N (`houseSn`, `dsSbd`) : 주택형 N (`dsList01`)
- **일정은 회차 배열** `notice_rounds(kind: subscription|documents|winner|contract, starts_at, ends_at, label)`. `schedule_kind`(fixed / rolling / until_notice / tbd)도 둔다.
- 마이홈 행의 `url`에서 `panId`를 뽑아 LH 공고와 **정확히 매칭**한다. 매칭되면 LH 상세가 우선한다.
- 금액은 `number | null`과 `amount_note`("공고문 참조")로 저장한다.
- 진행 상태(접수예정·접수중·마감)는 저장하지 않고 일정으로 계산한다 (마이홈 `sttusNm`은 일반/정정 구분일 뿐이다).

## 4. 마일스톤

| # | 마일스톤 | 핵심 산출물 | 의존 | 복잡도 |
|---|---|---|---|---|
| M0 | 기반 세팅 | npm workspaces 모노레포(pnpm 미설치라 npm 사용, `apps/mobile`, `supabase/`, `packages/reco`, `packages/shared`), TS strict, ESLint/Prettier, Jest, CLAUDE.md 규칙, Supabase 로컬 | — | Low |
| M1 | DB 스키마·RLS | 마이그레이션: notices, notice_units, notice_rounds, notice_files, notice_eligibility, user_profiles, user_events, push_tokens, push_subscriptions, scheduled_pushes. RLS 정책과 테스트 | M0 | Medium |
| M2 | 수집 파이프라인 | 마이홈·LH 어댑터(fixtures 기반 TDD), Edge Function `ingest`, pg_cron, 변경 감지. **실제 구현**: 공용 코드는 Deno·Node 겸용 순수 TS(`supabase/functions/_shared/ingest/`)로 두고 zod 대신 손으로 쓴 응답 검사(의존성 없이 Deno 배포). 코드표 정리는 필요해질 때로 미룸 | M1 | **High** |
| M2b | SH·GH·청년안심 게시판 수집 | 기관별 robots.txt·약관 검토 보고서(**사용자 승인 필요**) → 승인된 기관만 어댑터 작성(목록만 하루 2~4회, 요청 간격 지연, 식별 가능한 User-Agent, 캐시) → 기관별 **수집률** 지표 | M2 | Medium |
| M3 | 자격 조건 추출 | 공고문 PDF → 텍스트 → 규칙 기반 추출(나이·소득 %·무주택·혼인기간·자녀·청약통장·거주지) + `parse_confidence`. 정답셋 20건으로 정확도 측정 | M2 | **High** |
| M4 | 추천 패키지 | `evaluateEligibility`, `scoreNotice`, `rankNotices`, 설명문 생성. 경계값 TDD, 커버리지 80% 이상 | M0 (M3 스키마) | Medium |
| M5 | 앱 골격·목록·상세 | **M5a 디자인 시스템 먼저**: [DESIGN.md](../DESIGN.md) 토큰 코드화(`packages/shared/theme.ts`, `motion.ts`), Pretendard, 기본 컴포넌트(Pressable 카드·버튼·칩·D-day 배지·타임라인), 컴포넌트 미리보기 화면 → 사용자 디자인 확인. **M5b**: NativeTabs·큰 제목, 목록(필터·정렬·D-day), 상세(일정 타임라인·주택형 칩·원문 링크) | M2 | **High** |
| M6 | 온보딩·프로필·추천 홈 | 단계별 선택 입력, 익명 Auth, "나에게 맞는 공고" 홈, 추천 사유, 내 정보 삭제 | M4, M5 | Medium |
| M7 | 푸시 알림 | 권한 프라이밍, 공고별 구독, 시점 설정, `scheduled_pushes` 계산·재계산, `send-due-pushes`, 딥링크, 야간 차단 | M5, M1 | **High** |
| M8 | 지도·캘린더·관심·비교 | react-native-maps 클러스터, 일정 캘린더, 관심·최근 본·비교(최대 3개) | M5 | Medium |
| M9 | 행동 기반 보정 | `user_events` 수집, 선호 벡터(지수 감쇠), ±20% 보정, 콜드스타트 20건 기준, 설정값 분리 | M4, M6 | Medium |
| M10 | QA·출시 준비 | Maestro E2E, 접근성(Dynamic Type·스크린리더·모션 감소), 개인정보 처리방침, EAS 빌드, 스토어 메타 | 전체 | Medium |
| P | 데이터 제공신청 (조건부, 비개발) | M2b 수집률이 많이 낮은 기관만 대상. 초안은 [data-offer-requests.md](data-offer-requests.md)에 작성 완료 → **사용자가 직접 제출** | M2b 결과 | Low |

권장 순서: M0 → M1 → M2 → M2b → (M3 ∥ M4) → M5 → M6 → M7 → M8 → M9 → M10. P는 M2b 결과를 보고 결정한다.

**수집률 정의 (M2b)**: 기관 게시판에 올라온 입주자 모집공고 중 우리 DB에 일정(접수 시작·마감)까지 정상 반영된 비율. 기준 기간 4주, 수동 표본 대조로 측정한다. **80% 미만이면 "많이 낮음"으로 보고 P를 진행한다** (기준값은 M2b 보고 때 사용자와 확정).

## 체크리스트

진행하면서 체크한다. 사용자 작업은 **(사용자)**로 표시한다.

- [x] 공식 API 실호출 확인 (마이홈·LH 3종), 샘플 `fixtures/` 저장
- [x] 데이터 제공신청서 초안 작성 ([data-offer-requests.md](data-offer-requests.md))
- [ ] 계획 승인 **(사용자)**
- [x] M0 기반 세팅 (npm workspaces, Expo SDK 58, `@homecoming/shared` 토큰 + 대비 테스트 23개, expo-doctor 20/20)
- [x] M1 DB 스키마·RLS 작성 (`supabase/migrations/`, pgTAP 15개 `supabase/tests/database/`)
- [x] M1 로컬 Supabase에서 마이그레이션 적용 + pgTAP 15/15 통과, `db lint` public 스키마 이슈 없음 (2026-12-19)
- [x] M2 마이홈·LH 수집 파이프라인 ([ingest.md](ingest.md)): 어댑터·합치기·정정 연결·저장 RPC·pg_cron. Jest 99개 + pgTAP 37개, 로컬 실수집으로 멱등성 확인 (2026-12-19)
- [ ] M2 운영 배포: `db push`·`functions deploy ingest`·Vault 비밀 등록 **(사용자 확인 후)**
- [x] M2 분양(05) 공급정보 금액 필드 실측 → `sale_price` 채우기 (2026-12-20): 블록마다 오는 칸 이름 줄(`dsListNNNm`)로 매핑. 분양가 `SIL_AMT`(또는 이름이 "평균분양가격"인 `LS_GMY`), 금회공급 `SIL_HSH_CNT`. 1천만 원 미만 분양가는 단위 오류로 보고 비움(수원당수 B-3 실측: 천 원 단위). 로컬 LH 분양 36건 중 8건에 분양가
- [x] M5b 목록에서 정정된 원공고 숨기기 (`previous_notice_id`로 참조되는 공고) → `notice_cards` 뷰에서 뺀다
- [x] M2b-1 SH 게시판 검토 → 2026-12-19 오후 재확인: 모집공고 게시판 경로는 `*`에 허용, AI 크롤러만 전체 차단 → 2026-12-19 사용자 승인("네, 만들어줘") ([board-review.md](board-review.md))
- [x] M2b-2 GH 게시판 검토 → 본사 gh.or.kr은 `Disallow: /`, **청약·임대센터 apply.gh.or.kr은 `Allow: /*` → 수집 가능** ([board-review.md](board-review.md))
- [x] M2b-3 서울 청년안심주택 검토 → robots.txt 없음, 금지 문구 없음, 서버 렌더링 목록에 청약신청일 있음 → **승인 시 저빈도 수집 가능** ([board-review.md](board-review.md))
- [x] M2b-4 기관별 수집 허용 여부 승인 **(사용자)** → 2026-12-19 "zip9home 에 있는 공고 수집 로직 분석하고 거기서 모자란 부분 있으면 보완해서 쓰자" (zip9home 출처 사용)
- [ ] M2b-5 승인된 기관 어댑터 구현 (저빈도·캐시·실패 격리) — [zip9home-review.md](zip9home-review.md)
  - [x] 청약홈 분양정보 API (공공지원민간임대·민간임대, 공식 API)
  - [x] 서울 청년안심주택 soco 목록 JSON
  - [x] GH 청약·임대센터 (apply.gh.or.kr sr7150·sr7155, 상세 공급일정·주택형·접수처)
  - [x] SH 모집공고 (i-sh.co.kr m_247 목록 2쪽 + 상세 회차당 8건: 접수·서류·발표·계약 일정, 공급 호수, 문의처, 첨부 링크)
  - [x] iH 공지사항 임대 모집 (2026-12-21 사용자 승인 "ih 수집 진행해"): 일반임대 목록 50건 → 모집 글, 상세에서 첨부 링크, 공고문 PDF는 ingest-pdf가 접수 기간·자격 조건을 읽는다. 로컬에서 모집 7건 수집(실패 0), PDF 1건 읽어 11.09~11.13 확인
  - [x] 롯데 엘리스 민간임대: 제목 수집(2026-12-20) + 이미지 OCR은 GitHub Actions에서 (2026-12-21, 아래)
  - [x] 청약홈 ↔ 청년안심주택 중복 확인 → 2026-12-19 실측(청년안심주택 150건, 07-30~12-19)에서 겹침 0건 → 합치기 불필요, 점검 쿼리만 [ingest.md](ingest.md)에 둠
- [ ] M2b-6 기관별 수집률 4주 측정 → 보고
  - [x] 누락 점검 스크립트 `npm run audit:coverage` + 2026-12-20 결과 ([coverage-audit.md](coverage-audit.md)): GH·SH·청년안심·청약홈 임대 100%
  - [x] 청약홈 APT 공공분양(국민주택·공공 사업주체) + 공공 무순위·임의공급 수집 → GH·iH·지방공사 공공분양, LH 민간참여 단지. 2026-12-20 재점검 90일 44건 100% (`applyhome-sale.ts`)
  - [x] 롯데 엘리스: 제목만으로 1차 수집(단지·접수일·원문 링크) — 2026-12-20 재점검 28일 11/11 (`elyes.ts`)
  - [x] 롯데 엘리스 상세 이미지 OCR (2026-12-21): GitHub Actions `elyes-ocr`(6시간마다) → Tesseract 한국어 + 표 테두리 지우기 → 보증금·월세·세대수, 제목에 기간 없는 글의 신청기간. 로컬 11건 모두 표, 10건 기간, 실패 0 ([ingest.md](ingest.md))
  - [ ] 운영: GitHub 저장소 Secrets `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` 등록 **(사용자 승인)** — 없으면 워크플로가 건너뛴다
  - [x] 지방공사 임대 공고 점검 (2026-12-20, [coverage-audit.md](coverage-audit.md)): 9개 기관 최근 3개월 모집 23건 이상이 빠짐. 전북만 마이홈·청약홈으로 들어온다
  - [x] 지방공사 임대 게시판 저빈도 수집 (2026-12-20, `locorp.ts`): 대구·울산·대전·경북·경남·충남 6곳, 제목·게시일·원문 링크만. 로컬 수집 25건(9개월 치 포함), 실패 0. 부산은 식별 User-Agent에 403이라 제외
  - [x] 지방공사 공고 접수 일정 (2026-12-20): 대구·경북·경남은 상세 본문에서 접수 기간을 읽는다. 로컬에서 상세 15건 중 12건 기간 채움(나머지 3건은 첨부에만 있음)
  - [x] 울산·대전 첨부 공고문 PDF에서 접수 기간 읽기 (2026-12-21, `runLocorpPdf`): 로컬에서 최근 60일 공고문 5건 모두 읽음, 4건 기간 채움(율동위드유 1건은 PDF에서 기간을 찾지 못함). 지방공사 25건 중 15건 일정 확정
  - [x] 남은 원문 확인(tbd) 공고 숨기기 (2026-12-21): 게시 후 60일 지나면 목록·추천·지도에서 뺀다(`openNoticesFilter`, `TBD_HIDE_DAYS`). 상시·공고 시까지 모집은 그대로, 게시일이 없으면 처음 본 날 기준. 로컬에서 일정 미정 74건 → 23건
  - [x] 광주(게시판 막는 취지)·전남(접속 차단)·강원(공식 주소 미확인, gwd.co.kr 무응답) 제공신청 초안 추가 (2026-12-21, [data-offer-requests.md](data-offer-requests.md) 4~6). 세 곳 모두 마이홈·청약홈에 공고 0건
- [ ] P 수집률이 많이 낮은 기관이 있으면 제공신청서 제출 **(사용자)** → 결과를 data-offer-requests.md에 기록
- [x] M3 자격 조건 추출 (유형별 법정 기준 + SH 본문 + GH 공고문 PDF, 공고 × 계층 저장. 검증 세트 87.5%·학습 세트 100%는 과적합 — [eligibility.md](eligibility.md))
  - [x] Edge Function PDF 단계 Deno 실측 (2026-12-20, 1건 성공. CPU 한도 때문에 별도 함수 `ingest-pdf`로 분리)
  - [ ] 배포 후 `ingest_pdf_attempts` 실패 비율 확인 (호스팅 CPU 2초 한도)
  - [x] 매입임대·전세임대·청년안심주택 법령 기준 확인 (2026-12-20) — 매입·전세 업무처리지침(2026.12.8 시행)과 서울시 안심주택 조례 원문을 읽고 `law.ts`에 넣었다. 정답셋 100%·검증셋 87.5% 유지, 로컬 재수집으로 52줄 갱신 ([eligibility.md](eligibility.md))
- [x] M4 추천 패키지 (`packages/reco`: 자격 판정·점수·행동 보정·순위, Jest 76개, 줄 커버리지 97% — 설계는 [reco.md](reco.md))
- [x] 디자인 방향·토큰 정의 ([DESIGN.md](../DESIGN.md))
- [x] M5a 디자인 시스템 코드화 + 컴포넌트 미리보기 (2026-12-20)
  - 공용 함수 `packages/shared`: `notice.ts`(D-day·단계·타임라인, KST), `format.ts`(금액·날짜), 치수 토큰 `size`
  - 컴포넌트 `apps/mobile/src/ui/`: `AppText`, `PressableScale`(누르는 순간 0.97·120ms, 동작 줄이기면 불투명도만), `Button`, `Chip`, `DdayBadge`, `NoticeCard`(일반·주인공), `Timeline`
  - 미리보기 `src/app/index.tsx` (네이티브 스택 큰 제목). 웹 미리보기: `.claude/launch.json`의 `mobile-web` (웹 출력은 `single`)
  - Expo 템플릿 화면·컴포넌트 삭제
  - [x] Pretendard v1.3.9 OTF 5종 (`apps/mobile/assets/fonts/`, OFL-1.1, 2026-12-20 승인 후 받음). 불러올 때까지 스플래시 유지, 실패하면 시스템 글꼴
  - [ ] 7절 게이트 중 큰 글씨(Dynamic Type 최대)·동작 줄이기·iOS 실기기 확인 (웹에서는 다크·라이트만 확인)
- [x] M5a 디자인 확인 **(사용자)**: 시안 비교 뒤 홈 B, 찾기·상세 A로 결정 (2026-12-23)
- [x] 새 디자인 적용: 토큰·집 그림·홈·찾기(검색·월세 필터)·상세, 앱 아이콘 (2026-12-23)
- [ ] 새 디자인 실기기 확인 (큰 글씨·모션 줄이기 포함) **(사용자)**
- [ ] M5b 앱 골격·목록·상세 (2026-12-20 1차 구현, 사용자 확인 전)
  - [x] 탭(NativeTabs: 공고·디자인) + 탭마다 큰 제목 스택. 디자인 미리보기는 `/design`
  - [x] 목록: 상태(접수 중·접수 예정)·임대/분양·지역 칩, 마감 임박순/새로 올라온 순, 30개씩 더 불러오기, 당겨서 새로고침, 마감 공고 제외
  - [x] 상세: D-day, 금액(범위), 주택형 칩(고르면 그 금액), 일정 타임라인(모집 공고 + 회차), 첨부·문의, 원문 보기
  - [x] 금액 최소~최대: `notice_cards` 뷰가 주택형 금액으로 범위를 만든다 (`20261219000900_notice_cards.sql`, pgTAP 007)
  - [x] 수집 오류 수정: GH 주택형 표를 칸 머리 이름으로 읽기(예비입주자 칸이 끼면 세대수를 보증금으로 읽던 문제), LH 공공임대(리츠) 공급정보 칸 이름(HTY_NM·MM_RFE·RSDN_DDO_AR)
  - [ ] 앱 데이터 주소: 지금은 로컬 Supabase(`apps/mobile/.env.local`). 실기기·배포 주소는 배포 때
  - [ ] 큰 글씨·동작 줄이기·iOS 실기기 확인, 디자인 확인 **(사용자)**
- [x] M6 온보딩·프로필·추천 홈 (2026-12-20)
  - 익명 Auth(세션은 AsyncStorage), 한 화면 한 질문 온보딩 12단계(건너뛰기·나중에·한 질문만 고치기), `user_profiles` 저장
  - 탭 3개(추천·공고·내 정보), 상세는 루트 스택으로 이동. 추천 홈: 주인공 카드 3개 + 목록 + 추천 사유 태그 + 참고용 문구
  - 상세 "나와 맞는지" 체크 리스트(계층별 조건 중 가장 유리한 것), 내 정보 요약·수정·모두 지우기(`delete_my_data`)
  - `notice_cards`에 `area_min`·`area_max` 추가(마이그레이션 `20261220000200`). 대학생 계층은 재학 여부를 몰라 늘 "확인 필요"
  - 웹 미리보기로 온보딩→저장→추천→상세→수정→삭제 흐름, 라이트·다크 확인. Jest 400 · pgTAP 67
- [ ] M6 실기기 확인: 큰 글씨(Dynamic Type 최대)·모션 줄이기·SF 심볼·햅틱 **(기기 필요)**
- [x] M6 후속: 소득을 월소득 금액으로 고르기 (2026-12-20) — 가구원 수에 맞춰 "월 381만 원 이하"처럼 보여 주고 저장은 % 구간 그대로(정확한 소득은 받지 않음). 표: 마이홈포털 도시근로자 월평균소득(2026년도 적용기준)·보건복지부 기준 중위소득(2026·2027) → `packages/reco/src/income.ts`. 통합공공임대(중위소득 기준)도 이제 금액으로 비교한다. **해마다 표를 새로 받아 고친다** (도시근로자 표는 보통 봄, 중위소득은 8월 고시·1월 적용)
- [x] M6 후속: 내 정보 지우기 때 익명 계정도 삭제 (2026-12-20) — `delete_my_data`로 데이터를 먼저 지우고, `delete-account` Edge Function이 요청한 사용자 본인의 auth 사용자를 service role로 지운다(사용자 테이블은 모두 cascade). 로컬에서 토큰 없음·anon 키 401, 본인 토큰 삭제·같은 토큰 재사용 401, 프로필·이벤트 cascade 확인
- [x] M7 푸시 알림 — 코드·로컬 검증 (2026-12-20)
  - DB(`20261220000300_push.sql`): 시점 계산(KST d3·d1 10시, d0 9시, 마감 전날 10시), 구독·기본 시점·접수 회차 변경 트리거로 재계산, 일정 변경 즉시 알림(야간이면 08시), `register_push_token`(기기 토큰을 새 사용자로 이전), `claim_due_pushes`(service_role 전용, 10분 점유, 야간 0건), 5분 cron
  - Edge `send-due-pushes`: Expo 발송(100개씩) → 티켓 저장 → 15분 뒤 영수증 확인 → `DeviceNotRegistered` 토큰 끔. 로컬에서 service 키 200 / anon 키 401 확인
  - 앱: 권한 프라이밍 시트, 상세 알림 카드(켜기·바꾸기), 시점 시트(공고별·기본), 내 정보 알림 영역, 알림 탭 → 상세 딥링크 + `push_open` 기록. 웹은 안내만
  - pgTAP 83 · Jest 417
- [ ] M7 실기기 확인: 예약 푸시 도착 → 탭하면 상세, 일정 변경 시 재예약 **(사용자: 아래 준비 후)**
  - `eas init`으로 EAS 프로젝트 연결(`extra.eas.projectId`), iOS APNs 키·Android FCM 자격 증명(`eas credentials`), 개발 빌드 설치
  - 운영 배포: `db push`(마이그레이션 `20261220000100`~`0300`), `functions deploy send-due-pushes`. Vault 비밀은 수집과 같은 이름을 쓴다. Expo 푸시 보안을 켜면 `EXPO_ACCESS_TOKEN` secret
- [ ] M7 후속: 토큰 이전은 토큰 값을 아는 사용자면 누구나 할 수 있다 (Expo 토큰은 기기 밖으로 잘 나가지 않아 위험은 낮음). 필요하면 기기 설치 ID로 묶기
- [x] M8 캘린더·관심·최근 본·비교 (2026-12-20)
  - 관심 탭: 관심(서버 bookmarks, 기기를 바꿔도 남음) · 최근 본(기기, 30개) · 비교 바. 상세 헤더 하트, ‘비교에 담기’(최대 3개). 보기·관심·비교는 user_events에 기록(M9용)
  - 비교 화면: 지역·보증금·월세·분양가·면적·공급·접수 일정·내 조건을 열로. 가장 유리한 값 강조
  - 일정 캘린더: `calendar_rounds` 뷰(정정된 원공고 제외), 접수 시작·마감·발표 점, 전체/관심만, 날짜별 목록 → 상세 (2026-12-24: 접수 시작·마감만, 공고당 한 번씩으로 정리)
- [ ] M8 지도 **(좌표 채움 완료, 실기기 확인 남음)** — 좌표 출처는 주소정보누리집(행정안전부) 검색 API + 좌표제공 검색 API. 브이월드 지오코더는 "결과 별도 저장·DB화 금지"라 쓰지 않는다.
  - 이용 조건(2026-12-20 확인): 약관(2026-08-20 시행)에 결과 저장 금지 조항은 없다. 제15조 ②는 명시적 승인 없는 상업적 이용을 막으므로 키 신청서 활용 목적에 "좌표를 자체 DB에 저장해 지도에 표시"를 적는다. 유료화 전에는 도로명주소 도움센터(1588-0061)에 확인. 검색·좌표 키는 따로 발급(좌표 API에 검색 키 쓰면 E0001). 일 한도 안내 없음, 짧은 시간 다량 호출은 E0007
  - [x] 서버: `_shared/geo` (주소 → 검색어 정리, UTM-K(GRS80) → 위경도, 주소정보누리집 클라이언트, 회차 실행기), Edge Function `geocode` (키 없으면 건너뜀), 마이그레이션 `20261220000500_geo_points` (geo_points 캐시·대기열 RPC·notice_map_points 뷰·pg_cron 수집 20분 뒤)
  - [x] 앱: 공고 탭 오른쪽 위 지도 버튼 → `/map`. 격자 클러스터(`@homecoming/shared` clusterPoints), 정확한 단지(채운 원) / 같은 시군구 단지 평균 자리(점선 원, "대략") / 위치 미정 수 요약, 한 자리를 누르면 아래 패널에 공고 카드. 웹은 안내 화면
  - [x] 사용자: 주소정보누리집에서 검색·좌표제공 검색 API 승인키 신청 → `.env`의 `JUSO_SEARCH_KEY`, `JUSO_COORD_KEY` (운영은 `supabase secrets set`, 승인 필요)
    - [x] 검색 키 (2026-12-21): `.env` `JUSO_SEARCH_KEY`. 검색 API 정상, 응답에 admCd·rnMgtSn·udrtYn·buldMnnm·buldSlno 모두 있음 (실측). 같은 키로 좌표 API는 E0001 → 좌표 키는 따로 받아야 한다
    - [x] 좌표제공 검색 API 키 (2026-12-22) → `.env` `JUSO_COORD_KEY`. 실제 호출 정상
  - [x] 로컬 실행 (2026-12-22): 주소 567건 중 438건 좌표, 결과 없음 80, 번지 없음 49. 지도 화면 요약은 단지 위치 32건, 지역만 14건, 위치 미정 14건(지역 전체 모집 등). 서울시청 좌표로 좌표계 확인
  - [ ] 실기기: iOS Apple 지도·Android Google 지도 확인. Android는 Google Maps API 키(app.json `android.config.googleMaps.apiKey`)가 필요 — 발급은 사용자 승인
  - 검색 API는 비슷한 번호도 준다("신림동 1644" → 1644-4). 도로명(동·리)과 번호가 모두 같은 결과만 쓴다. "633번지 일원", "외 1필지"는 대표 지번을 묻고, 인천 옛 구(중·동·서구)는 결과가 없으면 구를 빼고 다시 묻는다
  - 번지가 없는 주소("…지구 A2블록")는 묻지 않고 skipped로 저장, 결과 없음과 함께 30일 뒤 다시 묻는다
- [x] M9 행동 기반 보정 — 코드·로컬 검증 (2026-12-20)
  - DB(`20261220000600_behavior.sql`): `my_behavior_events(p_days)` 본인 이벤트 + 공고 특징(지역·공급 유형·보증금/분양가·면적). 같은 공고 보기는 KST 하루 1건, 최근 180일·최신 2000건, authenticated만 (security invoker, RLS 그대로)
  - reco: `FeatureSource`(마감된 공고 이벤트도 특징으로 씀), `behaviorReason` — 가점받은 공고에 "자주 본 지역/유형/가격대/넓이예요"(기준 `reasonMinSimilarity` 0.6). 기존 콜드스타트 20건·±20%·반감기 30일은 `reco.config.ts` 그대로
  - 앱(`data/behavior.ts`): 기록을 한곳으로(보기·관심·관심 해제·비교·알림 열기·**원문 보기 = apply_click** 추가). 내 정보 > 추천 > "내 활동 반영" 스위치(기본 켬, 기기 저장) — 끄면 기록도 순서 반영도 하지 않는다. 홈은 선호를 읽은 뒤 한 번만 정렬(순서가 튀지 않게), 반영 중이면 아래에 한 줄 안내
  - 웹에서 확인: 같은 공고를 20일에 걸쳐 본 기록을 임시로 넣자 그 공고가 주인공 카드 첫 자리로, 끄면 원래 순서, 끈 동안 상세를 열어도 기록 없음 (임시 기록은 지움). pgTAP 101 · Jest 469
- [x] M9 후속: "관심 없어요"(dismiss). 추천 홈 카드 길게 누르기(iOS 액션 시트·Android 대화상자·웹 확인 창, 스크린리더는 사용자 지정 동작)와 상세 화면 버튼. 숨긴 공고는 기기에 저장(최대 300개)하고 추천에서 뺀다. 숨긴 자리에는 "숨겼어요 · 되돌리기" 줄이 남고, 되돌리면 서버의 dismiss 기록도 지운다(본인 dismiss만 지울 수 있는 RLS, 20261220000800_dismiss.sql). 내 정보에 "숨긴 공고 N개 · 모두 다시 보기"
- [x] M9 후속: 프로필 없이 쓰는 사용자도 "자주 본 …" 활동 사유 태그(카드당 1개)는 보인다 (`activityTags`). 자격·희망 조건 태그는 계속 숨김
- [ ] M10 QA·출시 준비 — 계정 없이 할 수 있는 것 완료 (2026-12-20)
  - [x] 접근성 코드 점검: 누를 수 있는 요소 라벨·역할, 제목 header, 모든 애니메이션이 모션 줄이기를 따름(PressableScale·온보딩·지도·진행 막대). 새로 고칠 곳은 없었다
  - [x] Maestro E2E 흐름 4개(`apps/mobile/.maestro`, [README](../apps/mobile/.maestro/README.md)): 첫 실행·상세 관심/비교·내 활동 반영·온보딩 일부 답하기. `testID` `notice-card`·`personalize-switch`. `npm run e2e -w apps/mobile -- -e APP_ID=kr.jibalim.app` **(아직 실행 못 함: Maestro·기기 필요)**
  - [x] 앱 아이콘: Expo 템플릿 아이콘을 자체 아이콘(집 + 알림 점, accent·urgent 토큰)으로 교체. `node apps/mobile/scripts/make-icons.mjs`로 다시 만든다. iOS는 PNG 아이콘 사용(`assets/expo.icon` 템플릿은 더 쓰지 않음)
  - [x] app.json: Android 적응형 배경 accent, iPhone 전용, 암호화 수출 신고 `usesNonExemptEncryption: false`, 스플래시 96. `eas.json` 프로필 development·development-device·preview·production. expo-doctor 20/20
  - [x] 개인정보 처리방침: 원본 `apps/mobile/src/content/privacy.json` → 앱 화면(내 정보 > 앱 정보 > 개인정보 처리방침) + 웹 게시용 [privacy-policy.md](privacy-policy.md)(`node apps/mobile/scripts/export-privacy.mjs`). 국외 이전(Supabase·Expo·Apple/Google) 고지 포함
  - [x] 보관 기간: 활동 기록 1년 지나면 매일 자동 삭제(`20261220000700_retention.sql`, cron `purge-old-user-events`). pgTAP 105
  - [x] 내 정보 > 앱 정보: "정부·공공기관의 공식 앱이 아니에요" + 정보 출처 + 버전
  - [x] 스토어 등록 정보 초안 [store-listing.md](store-listing.md): 이름·부제·키워드·설명·스크린샷 목록·App Store 개인정보 라벨·Play 데이터 보안·심사 메모
  - [x] 번들 ID·패키지 이름 `kr.jibalim.app` (2026-12-20 사용자 결정, 스토어에 올린 뒤에는 바꿀 수 없다). 도메인은 지금 사지 않는다 — 처리방침은 Notion 공개 페이지 등 무료 주소에 게시. 유니버설 링크가 필요해지면 그때 도메인 구매
  - [x] `npm audit` 점검 (2026-12-20): moderate 22건 모두 개발·빌드 도구 안(jest의 `glob` 7, `@expo/fingerprint`의 `minimatch` 10). 앱 번들에는 들어가지 않는다. npm이 제안하는 수정은 `jest@19`·`expo@52`로 내리는 것이라 쓸 수 없고, `glob`은 14.0.5 이하 전부가 범위라 jest 30으로 올려도 남는다 → 바꾸지 않는다. Expo SDK·jest가 고친 버전을 쓰면 다시 확인
  - [ ] 사용자: 처리방침 자리표시 채우기(시행일·운영자·보호책임자 이름·이메일·Supabase 리전) → 웹에 게시해 URL 확보. 출시 전 법률 검토 권장
  - [ ] 사용자: `eas init`(Expo 계정), `eas env`에 운영 Supabase 주소·anon 키, Apple Developer·Google Play 계정
  - [ ] 실기기: Maestro 4개 흐름 통과, VoiceOver·TalkBack으로 홈→상세→알림 켜기, 큰 글씨(최대)에서 잘림 없음, 모션 줄이기에서 이동 애니메이션 없음, 다크 모드
  - [x] 실기기 1차 피드백 반영 (2026-12-21, 안드로이드 Expo Go):
    - 상세 일정: 접수 일정은 있는데 당첨자 발표가 없으면 "당첨자 발표 · 공고문에서 확인해 주세요" 단계를 넣는다 (지금 없는 출처: 청년안심주택 17·엘리스 7·지방공사 3·LH 4건)
    - 여러 단지 공고(예: LH 부천시 행복주택 5개 단지): "단지 n곳" 칩으로 단지를 고르면 그 단지의 금액·주택형·일정·자료만 보인다. 공통 공고문은 위, 단지 자료는 아래. LH 단지별 첨부(`dsSbdAhfl.LCC_NT_NM`)를 `notice_files.group_label`에 저장(`20261222000100_notice_file_groups.sql`, 기존 공고는 raw에서 채움)
    - Android 뒤로 가기: 더 돌아갈 화면이 없으면 "한 번 더 누르면 앱이 닫혀요" 토스트, 2초 안에 다시 누르면 닫힘
    - 홈 추천: 자격이 맞아 보이고 점수 70 이상(`isStrongMatch`)인 공고는 액센트 바탕·테두리 + "나와 잘 맞아요" 배지
  - [x] 공고문 PDF 당첨자 발표일 (2026-12-22): 청년안심주택·GH·지방공사 공고문에서 읽어 `notice_pdf_schedule`에 두고 상세 회차에 붙임 (청년안심주택 0→100%, 지방공사 0→25%) — `20261222000700_pdf_winner.sql`
  - [x] 엘리스 OCR 당첨자 발표 (2026-12-22): 낱말 좌표로 칸별 읽기, 최근 60일 15/15건. 접수 마감보다 앞선 발표일 막기 — `20261222000800_winner_guard.sql`
  - [x] LH 발표 안내 문구 3건, 접수 일정 없는 공고의 마감일, 정정 전 공고 숨기기 (2026-12-22)
- [x] 핵심 원칙 1 보완 (2026-12-21): 공고문 PDF 금액표 읽기 — 청년안심주택·GH·지방공사 금액 빈칸을 `notice_pdf_amounts`로 채움 (목록 범위·상세 줄). 채움률표는 [coverage-audit.md](coverage-audit.md)
- [x] LH 위치 보완 (2026-12-21): 여러 단지 공고의 단지 시군구(`region_areas`)로 표시·지역 비교 — LH 시군구 61% → 70%
- [x] LH 매입임대 공급 지역 (2026-12-21): 공급정보 지역 줄 → region_areas, 시도 "전국"·"OO 외" 보정 — LH 시군구 70% → 93% (첨부 주택목록은 robots.txt 금지라 안 읽음)
- [x] 지방공사·GH 위치 (2026-12-21): 공고문 PDF·주택목록 엑셀에서 단지 시군구 읽기(ingest-pdf area 단계), 대구 첨부 수집 — 지방공사 0% → 100%, GH 80% → 100%
- [ ] 핵심 원칙 1 남은 빈칸: 좌표(키 대기) · 당첨자 발표일(지방공사 3건은 공고문에 날짜 없음) (이미지 금액표·SH 금액 OCR은 2026-12-22 완료)
- [x] 당첨 가능성 1차 (2026-12-21, 사용자 승인으로 청약홈 경쟁률 API 추가): 수집(`competition.ts`, ingest-pdf), 저장·계산(`20261222000300_competition.sql` notice_competition·notice_chance), `@homecoming/reco` estimateChance, 상세 "당첨 가능성" 섹션. 방법은 [ingest.md](ingest.md)
  - [x] 사용자: 공공데이터포털에서 "한국부동산원_청약홈 청약접수 경쟁률 및 특별공급 신청현황 조회 서비스"(15098905) 활용신청 → 같은 키로 호출됨 (2026-12-21 승인 확인)
  - [x] 키 등록 뒤 (2026-12-21): 로컬 ingest-pdf로 후보 124건 모두 채움(715줄, 실패 0), 실제 응답 칸·표기 확인(미달 "(△21)", 공공지원민간임대의 공급 0·접수 0 특별공급 줄은 뺌), 상세 화면 확인(부산 강서구 "높아요", 평택 공공분양 "대략 115명 중 1명")
  - [ ] 운영 배포 뒤 첫 며칠: ingest-pdf 경쟁률 로그(competition_done) 확인 — 승인 필요(배포)
  - [ ] 다음: LH 임대(국민·행복) 경쟁률 출처 찾기(청약플러스 접수현황은 게시판 → 승인 필요), APT 당첨가점(getAptLttotPblancScore)으로 가점제 비교(프로필에 가점 항목 필요)
  - [x] 목록 카드에 당첨 가능성 (2026-12-22): `notice_chances`(최대 100개 한 번에), 추천·공고·관심·지도 카드. 높으면 "당첨 가능성 높아요", 아니면 "지난 공고 약 n명 중 1명 당첨". 접수 끝난 공고는 안 보임
- [x] 지난 회차 경쟁률·내 조건 당첨 확률·확률 높이는 방법 (2026-12-24): 기획 [win-odds.md](win-odds.md). LH 매입임대 신청 현황 수집, SH 결과 3회차, 상세 화면, 카드 문구
  - [x] 운영 배포(`20261222001900`·`20261222002000`, ingest-pdf)와 지난 매입임대 결과 채우기 (2026-12-24): 마감된 26건을 읽어 14건에 결과(246줄), SH 3회차(297줄). 접수 중·예정 46건 중 경쟁률이 보이는 공고는 9건 — LH 행복주택·영구임대는 15160376 승인, 부산·경남·충북 매입임대는 접수가 시작되면 채워진다
  - [x] LH 건설임대 경쟁률·합격선 (2026-12-24, 로컬): 15160376 승인. 전국 최근 2년 1,066회차·9,662줄, 같은 단지의 지난 결과 우선, 상세에 "지난번 합격선"
  - [x] SH 행복주택·청년 매입임대 2026년 1차 335줄, 상세에 "내 순위라면" (2026-12-24, 로컬)
  - [x] 새 기관: 안양도시공사 수집(전북·강원은 약관 때문에 제외), 마이홈과 겹치는 공고 잇기 (2026-12-24)
  - [x] 운영 배포 (2026-12-24, `20261224000600`까지): `20261224000100`·`20261224000200`, `ingest-pdf`, `ingest`(신혼 7년 기본값·공급 0)
- [x] 상세 첨부 없음 안내, 비교에 담기를 핵심 숫자 아래로, 캘린더 시작·마감만 (2026-12-24)
- [x] 핵심 원칙 2 보완 (2026-12-21): 매일 누락 점검 워크플로 `.github/workflows/coverage-audit.yml` (빠지면 실패 알림, 범위 밖 사업주체 = 새 출처 후보)
  - [ ] 사용자: 저장소 Secrets `SUPABASE_URL`·`SUPABASE_ANON_KEY`·`DATA_GO_KR_KEY` 등록 (운영 배포 후)
  - [ ] 목록에 없는 기관을 스스로 찾기(검색 API) — 새 출처라 승인 필요
  - [ ] 스크린샷 촬영(6.9형 iPhone·Play 휴대전화), 운영 배포(`db push` 마이그레이션 `0100`~`1100`·`20261221000100`·`20261221000200`·`20261222000100`·`20261222000200`·`20261222000300`·`20261222000400`·`20261222000500`·`20261222000600`·`20261222000700`·`20261222000800`·`20261222000900`·`20261222001000`·`20261222001100`·`20261222001200`·`20261222001300`·`20261222001400`·`20261222001500`, Edge Function 5개: ingest·ingest-pdf·send-due-pushes·geocode·delete-account) — 승인 필요

### 마일스톤별 완료 기준 (요약)
- **M2**: 로컬에서 `ingest-*`를 실행하면 실제 공고가 notices에 들어가고, 같은 실행을 반복해도 중복이 생기지 않는다(멱등). 정정공고가 이전 공고와 연결된다.
- **M3**: 정답셋 기준으로 필드별 정확도를 보고한다. 확신도가 낮은 필드는 `maybe`로 처리된다.
- **M4**: 청년·신혼·고령·다자녀·소득 초과·유주택·정보 누락 케이스가 통과한다.
- **M7**: 테스트 공고 일정으로 실제 기기에 예약 푸시가 도착하고, 탭하면 상세로 이동한다. 일정이 바뀌면 예약이 다시 계산된다.

### 마일스톤마다 거치는 게이트
TDD(`tdd-workflow`) → 구현 → `/code-review` → (UI면) DESIGN.md 7절 디자인 게이트 + `/emil:review-animations` → (Auth·개인정보·푸시면) `security-review` → `graphify update .` → 변경 요약과 남은 위험 보고

## 5. 위험

| 위험 | 수준 | 대응 |
|---|---|---|
| 자격 조건이 PDF 자유 텍스트라 추출이 부정확함 | **높음** | 확신도·"확인 필요" 표시, 원문 링크 상시 노출, 정답셋으로 측정. 규칙 기반이 부족하면 LLM 추출 도입 여부를 그때 결정 |
| 마이홈 개발계정 1,000건/일 한도 | 중간 | numOfRows=100, 하루 4회, 변경분만 LH 상세 호출. 출시 전 운영계정(활용사례 등록) 증량 신청 |
| API 필드·형식 변경, `"공고문 참조"` 같은 비정형 값 | 중간 | zod 검증으로 실패 건만 격리하고 알림 로그를 남김. fixtures 회귀 테스트 |
| 접수 일정 변경·정정공고로 잘못된 시점에 푸시 | 중간 | 수집 때마다 변경 감지 → 예약 재계산 + "일정 변경" 알림 |
| 민감 개인정보(소득·자산·혼인) 보관 | 중간 | 구간값만 받음, RLS, 삭제 기능, 처리방침. 프로필을 기기에만 두는 방식도 M6에서 검토 |
| SH·GH 게시판 구조 변경으로 수집 중단 | 중간 | 기관별 어댑터 분리, 0건 수집 시 경고, 수집률 모니터링. 낮으면 제공신청(P) |
| 게시판 수집의 약관·법적 문제 | 중간 | 수집 전 robots.txt·약관 검토와 사용자 승인. 목록·링크만 저장하고 원문은 재배포하지 않음 |
| iOS 푸시 인증서·EAS 설정 지연 | 낮음 | M7 시작 전에 Apple Developer 계정 준비 (사용자 작업) |
| ECC 전체 플러그인의 세션당 약 35k 토큰 | 낮음 | 사용자 결정으로 유지. Headroom 프록시로 일부 상쇄 |

## 6. 사용자가 해야 할 일

- Supabase 프로젝트 생성 (M1 원격 배포 전)
- Expo 계정·EAS, Apple Developer / Google Play 계정 (M7, M10)
- M2b 기관별 수집 허용 여부 승인
- (수집률이 낮을 때) 데이터 제공신청서 제출 (P)
- 출시 전 앱 이름 확정

## 7. 다음 행동

승인하면 **M0(기반 세팅) → M1(스키마)** 부터 시작한다. 각 마일스톤이 끝날 때마다 보고하고 다음으로 넘어간다.

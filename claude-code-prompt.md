# Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱

> 아래 `---` 사이 전체를 새 프로젝트 폴더에서 연 Claude Code에 그대로 붙여 넣으세요.
> 0단계(도구 설치)는 Claude Code가 아닌 터미널에서 먼저 직접 해두는 것을 권장합니다.

---

## 역할과 목표

너는 이 프로젝트의 리드 엔지니어다. **전국 공공임대·분양 주택 공고를 모아 모바일 앱으로 보여주고, 사용자 조건에 맞는 공고를 추천하며, 사용자가 동의한 공고는 접수 시작 전에 푸시 알림을 보내는 앱**을 만든다.

- 참고 서비스: https://public-home.com (민간 업체 '공공주택알리미'). **기능 구성과 UX 흐름만 참고**한다.
  - 그 사이트의 디자인·문구·로고·데이터를 복제하지 않는다. 약관이 원문·자료의 무단 재배포와 과도한 호출을 금지한다.
  - 분석은 저빈도 브라우저 확인으로 제한한다. 크롤러·스크레이퍼는 만들지 않는다.
- **데이터는 공식 출처에서 직접 수집한다** (아래 "데이터 소스").
- 앱 이름과 브랜딩은 새로 짓는다. 가칭: `집알림`. 내가 나중에 바꿀 수 있게 상수로 분리한다.

## 확정된 기술 스택

| 영역 | 선택 |
|---|---|
| 앱 | **Expo (React Native, TypeScript, Expo Router)**, iOS·Android 동시 |
| 백엔드 | **Supabase**: Postgres, Auth(익명 로그인 후 선택적 계정 연결), Edge Functions, `pg_cron` |
| 푸시 | **Expo Push Notifications** (`expo-notifications` + Expo Push API, 서버 발송) |
| 상태·데이터 | TanStack Query, Zustand(로컬 UI 상태만) |
| 애니메이션 | Reanimated + Gesture Handler (emilkowalski 스킬 원칙 준수) |
| 테스트 | Jest + React Native Testing Library, 추천 로직은 순수 함수 단위 테스트, E2E는 Maestro |

## 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함)

| 도구 | 역할 | 반드시 지킬 규칙 |
|---|---|---|
| **ECC** (affaan-m/ECC) | **주 워크플로**: `/plan`, planner·architect·code-reviewer·security-reviewer 에이전트, tdd-workflow, e2e-testing, `/build-fix`, `/code-review` | 플러그인 설치와 수동 복사를 함께 하지 않는다(중복). 플러그인 설치 후 `hooks.json`을 settings.json에 다시 복사하지 않는다. continuous learning은 v1과 v2 중 하나만 켠다. Agent Teams는 토큰이 크게 늘어나므로 꼭 필요한 단계에서만 쓴다. |
| **Graphify** | 코드베이스·문서(공고 PDF 샘플, API 명세) 지식 그래프. 큰 탐색 전에 `/graphify query`, `/graphify explain` 사용 | **`--strict` 모드를 쓰지 않는다.** strict가 Read/Grep을 막으면 ECC 훅·에이전트와 충돌한다. 프로젝트 범위로만 설치한다(`graphify install --project`). 지시문은 CLI와 MCP 중 한쪽만 AGENTS.md에 넣는다. |
| **Headroom** | **프록시 모드**(`headroom wrap claude`)로 도구 출력·로그·대용량 API 응답 압축 | `headroom learn`은 쓰지 않는다(CLAUDE.md를 자동 수정해 ECC 규칙과 섞인다). 디버깅 중 압축 때문에 원문이 필요하면 `headroom_retrieve`로 원문을 확인하고 추측하지 않는다. `/context-budget`(ECC)은 Headroom 수치와 중복되므로 참고용으로만 쓴다. |
| **emilkowalski/skills** | UI·모션 품질: `emil-design-eng`, `animate-expo`, `gestures`, `review-animations`, `animation-performance` | 화면 작업이 끝날 때마다 `/emil:review-animations`로 검토한다. `learn-taste`가 쓰는 DESIGN.md는 디자인 토큰 문서로 두고, CLAUDE.md와 내용을 중복하지 않는다. |
| **GSD** | **이번 프로젝트에서는 사용하지 않는다** | ECC 계획 체계와 겹친다. 원 저장소(gsd-build/get-shit-done)도 2026-06 보관 처리되었다. |

**지시문 파일 소유권** (도구끼리 덮어쓰지 않게):
- `CLAUDE.md`: 프로젝트 규칙. 너와 ECC가 관리한다. 단 `## graphify` 섹션은 `graphify install`이 쓴 것이므로 손대지 않는다.
- `.claude/CLAUDE.md`, `.claude/skills/graphify/`: Graphify가 관리한다.
- `DESIGN.md`: 디자인 토큰과 모션 원칙. emilkowalski 스킬이 관리한다.

**훅 순서**: ECC와 Graphify가 모두 PreToolUse 훅을 건다. 설치 직후 `.claude/settings.json`과 플러그인 훅 목록을 출력해 나에게 보여주고, 충돌(같은 matcher에서 차단 동작이 겹치는 것)이 있으면 수정하기 전에 먼저 보고한다.

## 데이터 소스 (공식 출처만)

1. **공공데이터포털 – LH 분양임대공고 조회 API** (공고 목록, 상세, 공급정보, 일정). 인증키는 `.env`의 `DATA_GO_KR_SERVICE_KEY`.
2. **마이홈포털(국토교통부) 공공주택 모집공고 API**: 공공데이터포털에서 제공되는 경우 사용.
3. **SH(서울주택도시공사)·GH(경기주택도시공사)** 공고: 공개 API가 있으면 쓰고, 없으면 공식 게시판의 공개 목록만 저빈도(하루 몇 회)로 수집한다. robots.txt와 이용약관을 먼저 확인하고 결과를 나에게 보고한다.
4. 각 API의 실제 엔드포인트·파라미터·응답 필드는 **추측하지 말고 공식 명세 문서를 읽어 확인**한 뒤 `docs/data-sources.md`에 정리한다. 확인하지 못한 항목은 "미확인"으로 표시한다.

수집 파이프라인:
- Supabase Edge Function `ingest-notices`를 `pg_cron`으로 하루 4회(KST 06/12/18/23시) 실행한다.
- 기관별 어댑터(`adapters/lh.ts`, `adapters/sh.ts`, …)가 공통 스키마로 정규화한다.
- 기준키 `(source, source_notice_id)`로 upsert한다. 일정이 바뀌면 `notice_schedule_changes`에 이력을 남기고, 이미 예약된 푸시를 다시 계산한다.
- 공고 원문 PDF는 링크만 저장하고 재배포하지 않는다. 자격 조건 텍스트는 구조화 필드로 추출하되, **원문 확인 안내 문구를 항상 함께 표시한다.**

## 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정)

- `notices`: id, source(lh/sh/gh/…), source_notice_id, title, supply_type(국민임대/행복주택/영구임대/공공분양/신혼희망타운/매입임대/전세임대…), region_sido, region_sigungu, address, lat, lng, announce_date, apply_start_at, apply_end_at, winner_announce_at, deposit_min/max, monthly_rent_min/max, sale_price_min/max, area_min/max, original_url, pdf_url, raw(jsonb), updated_at
- `notice_eligibility`: notice_id, target_groups[](청년/신혼부부/고령자/다자녀/일반…), age_min/max, income_limit_pct(도시근로자 월평균소득 대비 %), asset_limit, car_asset_limit, homeless_required, subscription_account_required, residence_region_required[], marriage_years_max, children_min, raw_text, parse_confidence
- `user_profiles` (민감정보이므로 RLS로 본인만 접근): birth_year, household_size, monthly_income_bracket, total_assets_bracket, car_value_bracket, is_homeless, homeless_years, marital_status, marriage_years, children_count, has_subscription_account, subscription_months, residence_sido/sigungu, preferred_regions[], preferred_types[], budget_deposit_max, budget_rent_max, area_pref
- `user_events`: user_id, notice_id, type(view/bookmark/unbookmark/dismiss/push_open/apply_click), created_at
- `push_subscriptions`: user_id, notice_id, offsets[](D-3/D-1/D0/마감D-1), status
- `push_tokens`, `scheduled_pushes`(user_id, notice_id, kind, send_at, sent_at, ticket_id, receipt_status)

개인정보 원칙: 소득·자산은 **구간(bracket)으로만** 받는다. 프로필 입력은 모두 선택 항목으로 하고, 입력하지 않은 조건은 "확인 필요"로 처리한다. 앱 안에 "내 정보 삭제" 기능을 만든다. 개인정보 처리방침 초안을 `docs/privacy.md`로 작성한다.

## 추천 로직: 자격 필터 + 점수 + 행동 기반 보정

`packages/reco`에 순수 TypeScript 함수로 구현한다. 앱과 Edge Function에서 같은 코드를 공유한다.

1. **자격 판정** `evaluateEligibility(profile, eligibility) → { status: 'eligible'|'maybe'|'ineligible', reasons[] }`
   - 나이·소득·자산·무주택·혼인기간·자녀·청약통장·거주지 요건을 검사한다.
   - 프로필 값이 없거나 `parse_confidence`가 낮으면 `maybe`로 두고 이유를 남긴다. 사용자에게 "왜 추천됐는지 / 무엇을 확인해야 하는지"를 보여준다.
   - `ineligible`은 기본 목록에서 숨기되, "전체 보기"에서는 사유와 함께 볼 수 있게 한다.
2. **콘텐츠 점수** (0–100, 가중치는 `reco.config.ts`에 둔다): 희망 지역 일치(시도/시군구 단계별), 희망 유형, 예산(보증금·월세·분양가) 적합도, 면적 선호, 마감 임박도(접수 중이거나 7일 내 시작이면 가산), 신규성.
3. **행동 기반 보정**: `user_events`로 사용자별 선호 벡터(지역·유형·가격대·면적대의 지수 감쇠 가중 빈도)를 만들고, 콘텐츠 점수에 최대 ±20% 보정한다.
   - 콜드스타트(이벤트 20건 미만)에는 보정을 끈다.
   - dismiss한 공고와 유사한 공고는 감점한다.
   - 보정 강도는 설정값으로 두어 나중에 A/B 테스트할 수 있게 한다.
4. 출력: `rankNotices(profile, prefs, notices) → [{ notice, score, eligibility, explanations[] }]`
5. **테스트 먼저 작성**(ECC tdd-workflow): 청년·신혼부부·고령자·다자녀·소득 초과·무주택 아님·정보 누락 케이스를 픽스처로 만들고, 경계값(나이 상한, 소득 % 경계)을 반드시 포함한다.

## 푸시 알림

- 첫 실행 때 바로 권한을 묻지 않는다. 사용자가 처음 "알림 받기"를 누를 때 이유를 설명한 뒤 OS 권한을 요청한다.
- 공고 상세의 "알림 받기" 토글을 켜면 `push_subscriptions`가 생성된다. 기본 시점은 **접수 시작 D-1 09:00, 접수 시작 당일 08:30, 마감 D-1 18:00 (모두 KST)**. 설정 화면에서 **D-3 / D-1 / 당일 / 마감 전**을 사용자가 직접 켜고 끌 수 있다.
- 선택 기능: "새로 올라온 추천 공고" 요약 푸시(주 1~2회, 기본 꺼짐).
- 발송: `pg_cron`이 매 5분마다 `send-due-pushes` Edge Function을 실행해 `send_at <= now()`인 항목을 Expo Push API로 일괄 발송한다(최대 100건 단위). 그다음 receipts를 조회해 `DeviceNotRegistered` 토큰을 정리한다.
- 공고 일정이 바뀌면 예약을 다시 계산하고, 취소된 공고는 예약을 삭제한 뒤 "공고 변경" 알림을 보낸다.
- 알림을 탭하면 딥링크로 해당 공고 상세로 이동한다(Expo Router).
- 야간(21:00–08:00)에는 발송하지 않는다(정보통신망법 고려). 마케팅성 알림은 별도 동의를 받는다.

## 화면 (모바일 퍼스트, 원본 디자인 복제 금지)

1. 온보딩: 서비스 소개, 선택형 프로필 입력(단계별, 건너뛰기 가능), 희망 지역·유형
2. 홈 "나에게 맞는 공고": 추천 카드 목록(점수 배지, 자격 상태, D-day, 핵심 금액), 추천 사유 펼치기
3. 공고 찾기: 지역·유형·기관·가격·면적·접수 상태 필터, 정렬(마감 임박/최신/보증금·월세·분양가/면적)
4. 지도: 공고 위치 클러스터 (react-native-maps)
5. 캘린더: 접수·발표 일정
6. 공고 상세: 핵심 정보, 일정 타임라인, 자격 판정 결과와 사유, 원문/PDF 링크, 알림 토글, 관심 등록
7. 관심 공고 / 최근 본 공고 / 공고 비교(최대 3개)
8. 설정: 알림 시점, 프로필 수정, 내 정보 삭제, 개인정보 처리방침

디자인은 `DESIGN.md`에 토큰(색, 타이포, 간격, 반경, 모션 duration/easing)을 먼저 정의하고 시작한다. 모션은 의미가 있을 때만 쓰고 `prefers-reduced-motion`(접근성 설정)을 존중한다. 다크 모드와 Dynamic Type을 지원한다.

## 진행 방식

1. **0단계, 도구 확인**: 설치된 ECC·Graphify·Headroom·emilkowalski 스킬과 훅을 점검하고 결과표를 출력한다(위 호환성 규칙 위반 여부 포함). 설치 명령은 각 저장소의 최신 README를 다시 확인한 뒤 사용한다.
2. **1단계, 분석**: public-home.com을 브라우저로 저빈도 확인해 기능 목록과 사용자 흐름을 `docs/benchmark.md`에 정리한다. 공식 API 명세를 읽고 `docs/data-sources.md`를 작성한다. 나에게 보고하고 승인을 받는다.
3. **2단계, 계획**: ECC `/plan`으로 마일스톤을 나눈다. 아래 순서를 권장한다.
   - M1 모노레포·Supabase 스키마·RLS
   - M2 LH 어댑터와 수집 파이프라인
   - M3 추천 패키지(TDD)
   - M4 앱 목록·상세·필터
   - M5 프로필·온보딩
   - M6 푸시 구독·예약·발송
   - M7 지도·캘린더·비교
   - M8 행동 기반 보정
   - M9 SH/GH 어댑터
   - M10 QA·스토어 준비
4. 각 마일스톤마다 테스트 작성, 구현, ECC `/code-review`, (UI가 있으면) `/emil:review-animations`, (인증·개인정보·푸시면) security-review를 거친다. 그다음 변경 요약과 남은 위험을 보고한다.
5. 저장소 구조: `apps/mobile`(Expo), `supabase/`(migrations, functions), `packages/reco`, `packages/shared`(타입·스키마 zod), `docs/`
6. 비밀값은 `.env`와 Supabase secrets에만 둔다. 커밋하지 않고 `.env.example`을 만든다.

## 하지 말 것

- public-home.com의 데이터 수집·복제·API 역호출
- 공식 API 필드를 추측해서 하드코딩 (명세 확인 후 사용)
- 자격 판정을 "신청 가능 확정"처럼 표현 (항상 "참고용, 원문 확인 필요")
- 소득·자산 정확한 금액 수집, 동의 없는 마케팅 푸시, 야간 발송
- Graphify `--strict`, `headroom learn`, ECC 이중 설치, GSD 설치

## 완료 기준

- iOS·Android 개발 빌드에서 추천 목록, 필터, 상세, 알림 토글이 동작한다.
- 테스트용 공고 일정으로 예약 푸시가 실제 기기에 도착하고, 탭하면 상세 화면으로 이동한다.
- 추천 로직 단위 테스트가 통과하고 커버리지는 80% 이상이다.
- `docs/`에 data-sources, benchmark, privacy, architecture 문서가 있다.

먼저 0단계 결과와 1단계 분석 계획을 보여주고, 내 승인을 받은 뒤 진행해.

---

## (참고) 0단계: 터미널에서 미리 설치

> 명령은 조사 시점 기준입니다. 각 저장소 README에서 최신 명령인지 확인하세요.

```powershell
# ECC: 플러그인 방식 하나만 사용 (Claude Code 안에서)
# /plugin marketplace add https://github.com/affaan-m/ECC
# /plugin install ecc@ecc

# emilkowalski 스킬 (Claude Code 안에서)
# /plugin marketplace add emilkowalski/skills
# /plugin install emil@emilkowalski

# Graphify: 프로젝트 폴더에서, strict 없이
uv tool install graphifyy
graphify install --project

# Headroom: 프록시 모드
uv tool install --python 3.13 "headroom-ai[all]"
headroom wrap claude   # 이후 이 명령으로 Claude Code 실행
```

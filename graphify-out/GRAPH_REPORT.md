# Graph Report - homeComing  (2026-12-20)

## Corpus Check
- 225 files · ~291,464 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .otf 5, (none) 4, .example 2)

## Summary
- 1410 nodes · 3618 edges · 91 communities (70 shown, 21 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 62 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `518bf3e6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- (notices)/index.tsx
- useTokens
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- merge.test.ts
- extract.ts
- elyes.ts
- expo
- 데이터 소스 명세
- package.json
- send.ts
- reset-project.js
- dependencies
- DESIGN.md: 디자인 원칙과 토큰
- gh.ts
- compilerOptions
- reco/package.json
- shared/package.json
- compilerOptions
- onboarding.tsx
- mobile/tsconfig.json
- scripts
- Welcome to your Expo app 👋
- devDependencies
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- tokens.ts
- coverage-audit.ts
- data/push.ts
- data/behavior.ts
- src/testing.ts
- 개인정보 처리방침
- mobile/package.json
- applyhome-sale.test.ts
- notice.ts
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- score.ts
- merge.ts
- .claude/CLAUDE.md
- supabase/README.md
- rank.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- 공고 수집 파이프라인 (M2)
- myhome.ts
- applyhome
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 프로젝트 규칙
- juso.ts
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- color.ts
- 수집 누락 점검
- LICENSE-Pretendard.md
- gh.ts
- compare.tsx
- [id].tsx
- 추천 패키지 (M4)
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- reco/src/index.ts
- pipeline.ts
- behavior.ts
- ok
- expo-font
- 03-personalize-toggle.yaml
- expo-image@~58.0.19
- notices.ts
- expo-splash-screen
- expo-status-bar@~58.0.6
- expo-system-ui@~58.0.7
- 04-onboarding-answer.yaml
- map.tsx
- ingest-pdf/index.ts
- react-native-safe-area-context
- client.ts
- config.yaml
- E2E (Maestro)
- expo@~58.1.4
- expo-device
- 벤치마크: public-home.com (공공주택알리미)
- expo-linking@~58.0.17
- react-native-screens@~4.31.0
- @homecoming/reco@*
- @homecoming/shared@*
- react-dom@19.3.0
- @react-native-async-storage/async-storage
- react-native-maps

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 71 edges
2. `AppText()` - 65 edges
3. `cleanText()` - 48 edges
4. `runIngest()` - 46 edges
5. `ok()` - 44 edges
6. `err()` - 37 edges
7. `react-native` - 35 edges
8. `Button()` - 34 edges
9. `parseDate()` - 29 edges
10. `react` - 28 edges

## Surprising Connections (you probably didn't know these)
- `무엇을 대조하나` --references--> `applyhome()`  [INFERRED]
  docs/coverage-audit.md → scripts/coverage-audit.ts
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `자격 판정` --references--> `ok()`  [INFERRED]
  docs/reco.md → supabase/functions/_shared/ingest/types.ts
- `체크리스트` --references--> `Chip()`  [INFERRED]
  docs/plan.md → apps/mobile/src/ui/chip.tsx
- `체크리스트` --references--> `PressableScale()`  [INFERRED]
  docs/plan.md → apps/mobile/src/ui/pressable-scale.tsx

## Import Cycles
- None detected.

## Communities (91 total, 21 thin omitted)

### Community 0 - "(notices)/index.tsx"
Cohesion: 0.14
Nodes (16): FONTS, Root(), RootLayout(), SHEET, HomeLayout(), TabsLayout(), MeLayout(), NoticesLayout() (+8 more)

### Community 1 - "useTokens"
Cohesion: 0.13
Nodes (40): Match(), NoticeDetailScreen(), Onboarding(), Privacy(), greeting(), Home(), Intro(), openNotice() (+32 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "merge.test.ts"
Cohesion: 0.10
Nodes (27): ps, urbty, contentHash(), stableStringify(), isRecord(), lhDetailParams(), LhListItem, parseLhBlocks() (+19 more)

### Community 4 - "extract.ts"
Cohesion: 0.08
Nodes (40): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout (+32 more)

### Community 5 - "elyes.ts"
Cohesion: 0.14
Nodes (24): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+16 more)

### Community 6 - "expo"
Cohesion: 0.07
Nodes (27): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, predictiveBackGestureEnabled, usesNonExemptEncryption, reactCompiler (+19 more)

### Community 7 - "데이터 소스 명세"
Cohesion: 0.14
Nodes (15): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+7 more)

### Community 8 - "package.json"
Cohesion: 0.11
Nodes (21): devDependencies, jest@^29.7.0, ts-jest@^29.2.5, @types/jest@^29.5.14, typescript@~6.0.3, unpdf@^3.1.0, typescript, name (+13 more)

### Community 9 - "send.ts"
Cohesion: 0.11
Nodes (20): ANDROID_CHANNEL, buildMessages(), chunks(), clip(), deadToken(), DuePush, ExpoClient, ExpoMessage (+12 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, expo-constants@~58.0.16, expo-glass-effect@~58.0.6, expo-haptics@~58.0.8, expo-notifications@~58.1.12, expo-router@~58.1.1, expo-symbols@~58.0.5, react@19.3.0 (+9 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "gh.ts"
Cohesion: 0.11
Nodes (28): auditGh(), cell(), ghCategory(), GhDetail, ghDetailUrl(), ghKey(), GhListItem, normalizeGh() (+20 more)

### Community 14 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noUncheckedIndexedAccess, resolveJsonModule, skipLibCheck (+3 more)

### Community 15 - "reco/package.json"
Cohesion: 0.22
Nodes (8): main, name, private, scripts, test, typecheck, types, version

### Community 16 - "shared/package.json"
Cohesion: 0.22
Nodes (8): main, name, private, scripts, test, typecheck, types, version

### Community 17 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, allowImportingTsExtensions, lib, noEmit, types, extends, include, ../../../tsconfig.base.json

### Community 18 - "onboarding.tsx"
Cohesion: 0.08
Nodes (46): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, StepBody(), styles, toggle() (+38 more)

### Community 19 - "mobile/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, paths, strict, extends, include, @/assets/*, expo/tsconfig.base

### Community 20 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, android, e2e, ios, lint, reset-project, start, web

### Community 21 - "Welcome to your Expo app 👋"
Cohesion: 0.29
Nodes (6): Get a fresh project, Get started, Join the community, Learn more, Other setup steps, Welcome to your Expo app 👋

### Community 22 - "devDependencies"
Cohesion: 0.18
Nodes (11): { defineConfig }, expoConfig, devDependencies, eslint@^9.0.0, eslint-config-expo@~58.0.4, @types/react@~19.3.0, typescript@~6.0.3, typescript (+3 more)

### Community 23 - "AGENTS.md"
Cohesion: 0.33
Nodes (5): Building with EAS, Commands, Expo has changed — do not trust your training data, Navigation & Routing, Rules

### Community 25 - "reco/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 26 - "shared/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 27 - "tokens.ts"
Cohesion: 0.08
Nodes (51): AlertCardProps, styles, ButtonProps, look, styles, ChipProps, styles, ChoiceProps (+43 more)

### Community 28 - "coverage-audit.ts"
Cohesion: 0.12
Nodes (16): args, DbNotice, dbNotices(), mobileEnv(), Section, sections, since, SKIP_BOARDS (+8 more)

### Community 29 - "data/push.ts"
Cohesion: 0.10
Nodes (36): AlertsSheet(), close(), styles, Alerts(), styles, close(), POINTS, PushPrimer() (+28 more)

### Community 30 - "data/behavior.ts"
Cohesion: 0.19
Nodes (15): Personalize(), BehaviorState, COLD_START_EVENTS, EventRow, fetchPreferences(), listeners, loadEnabled(), num() (+7 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.36
Nodes (8): p, eligibility(), events(), notice(), NOW, profile(), youth, youthRule

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): @expo/ui@~58.2.0, expo-web-browser@~58.1.0, react-native-gesture-handler@~3.3.0, react-native-worklets@0.13.3, main, name, private, version (+4 more)

### Community 34 - "applyhome-sale.test.ts"
Cohesion: 0.21
Nodes (10): ApplyhomeItem, ApplyhomeModel, dropCoveredByLh(), isLhOnly(), parseApplyhomeModels(), apt, models, opt (+2 more)

### Community 35 - "notice.ts"
Cohesion: 0.19
Nodes (12): formatWon(), splitWon(), splitWonRange(), kstDay(), NoticePhase, NoticeSchedule, parse(), relative() (+4 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.07
Nodes (26): dest, here, left, lines, md, p, src, ACCENT (+18 more)

### Community 38 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.18
Nodes (12): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 4. 마일스톤, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림) (+4 more)

### Community 39 - "score.ts"
Cohesion: 0.35
Nodes (11): areaFit(), budgetFit(), clamp01(), Config, freshness(), isClosed(), kstDay(), scoreNotice() (+3 more)

### Community 40 - "merge.ts"
Cohesion: 0.32
Nodes (12): baseTitle(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections(), mergeNotices() (+4 more)

### Community 43 - "rank.ts"
Cohesion: 0.15
Nodes (19): EligibilityListProps, FIELD_LABEL, GROUP_LABEL, RankOptions, STATUS_LINE, STATUS_ORDER, recoConfig, ReasonTag (+11 more)

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.29
Nodes (7): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 공공데이터 제공신청서 초안 (3건), 공통 문구 (세 건에 같이 사용), 제출 후, 진행 기록

### Community 47 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.18
Nodes (11): 공고 수집 파이프라인 (M2), 구조, 규칙, 남은 일, 누락 점검, 로컬 실행, 롯데 엘리스 (2026-12-20), 배포 (사용자 확인 후) (+3 more)

### Community 48 - "myhome.ts"
Cohesion: 0.15
Nodes (46): ApplyhomeOp, isApplyhomeRental(), normalizeApplyhome(), category(), isPublicSupply(), mainSupplier(), modelName(), normalizeApplyhomeSale() (+38 more)

### Community 49 - "applyhome"
Cohesion: 0.31
Nodes (10): applyhome(), auditApplyhome(), auditElyes(), auditSoco(), board(), day(), form(), report() (+2 more)

### Community 50 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 51 - "프로젝트 규칙"
Cohesion: 0.50
Nodes (4): graphify, 디자인 (최우선), 문서, 프로젝트 규칙

### Community 52 - "juso.ts"
Cohesion: 0.12
Nodes (20): geocodeQuery(), createJusoGeocoder(), call(), geocode(), GeocodeOutcome, JUSO_ENDPOINTS, JusoBody, JusoCommon (+12 more)

### Community 53 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 54 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 55 - "수집 누락 점검"
Cohesion: 0.40
Nodes (5): 결과 (2026-12-20, 로컬 DB 749건), 무엇을 대조하나, 보완 후 (2026-12-20, 같은 날), 수집 누락 점검, 해석 (보완 전)

### Community 57 - "gh.ts"
Cohesion: 0.09
Nodes (45): auditSh(), bodySubscription(), fileKind(), scheduleRounds(), span(), toRound(), fieldKind(), isShRecruit() (+37 more)

### Community 58 - "compare.tsx"
Cohesion: 0.16
Nodes (17): area(), bestIndex(), CompareScreen(), ELIGIBILITY_LABEL, Line, styles, fetchCandidates(), fetchRecoItems() (+9 more)

### Community 59 - "[id].tsx"
Cohesion: 0.10
Nodes (39): CalendarScreen(), styles, TONES, WEEK, areaLabel(), BookmarkButton(), Detail(), prices() (+31 more)

### Community 60 - "추천 패키지 (M4)"
Cohesion: 0.20
Nodes (11): NoticeDetail, 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정 (+3 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 63 - "reco/src/index.ts"
Cohesion: 0.19
Nodes (17): bracketLevel(), Config, eok(), evaluateRule(), possibleAges(), STATUS_RANK, won(), matchRegion() (+9 more)

### Community 64 - "pipeline.ts"
Cohesion: 0.09
Nodes (34): EligibilityPayload, ApplyhomeSaleOp, ApiClient, LhBlocks, EligibilityWrite, IngestOptions, IngestStats, IngestStore (+26 more)

### Community 65 - "behavior.ts"
Cohesion: 0.21
Nodes (13): band(), behaviorMultiplier(), behaviorReason(), Config, DIMS, noticeFeatures(), REASON, similarities() (+5 more)

### Community 66 - "ok"
Cohesion: 0.19
Nodes (20): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), setEligibility(), shDetailedIds(), upsert(), ghPdfCandidates() (+12 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 70 - "notices.ts"
Cohesion: 0.05
Nodes (60): CATEGORY, REGIONS, SORT_LABEL, STATUS, styles, fetchMonth(), MonthState, Row (+52 more)

### Community 74 - "04-onboarding-answer.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 75 - "map.tsx"
Cohesion: 0.15
Nodes (14): easeOut, MapScreen(), styles, Summary(), MapCanvas, MapCanvasHandle, MapCanvasProps, cardShadow() (+6 more)

### Community 76 - "ingest-pdf/index.ts"
Cohesion: 0.19
Nodes (5): lhDetailedPanIds(), upsert(), intIn(), safeEqual(), LogEvent

### Community 78 - "client.ts"
Cohesion: 0.16
Nodes (10): JusoGeocoderOptions, ApiClientOptions, BYTE_HOSTS, EndpointName, ENDPOINTS, KEY_PARAM, MAX_FILE_BYTES, normalizeServiceKey() (+2 more)

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 83 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.33
Nodes (6): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미)

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 505 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ok()` connect `ok` to `pipeline.ts`, `applyhome-sale.test.ts`, `merge.test.ts`, `elyes.ts`, `ingest-pdf/index.ts`, `gh.ts`, `client.ts`, `공고 수집 파이프라인 (M2)`, `myhome.ts`, `juso.ts`, `gh.ts`, `추천 패키지 (M4)`?**
  _High betweenness centrality (0.325) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `(notices)/index.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1422924901185771 - nodes in this community are weakly interconnected._
- **Why does `체크리스트` connect `useTokens` to `behavior.ts`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`, `juso.ts`, `[id].tsx`, `data/behavior.ts`?**
  _High betweenness centrality (0.319) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `useTokens` be split into smaller, more focused modules?**
  _Cohesion score 0.1254355400696864 - nodes in this community are weakly interconnected._
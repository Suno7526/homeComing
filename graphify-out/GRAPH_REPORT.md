# Graph Report - homeComing  (2026-12-20)

## Corpus Check
- 181 files · ~273,148 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .otf 5, (none) 4, .example 2)

## Summary
- 1171 nodes · 2962 edges · 58 communities (53 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 53 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c2c76159`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ui/index.ts
- useTokens
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- parseMyhomeResponse
- extract.ts
- elyes.ts
- expo
- 데이터 소스 명세
- package.json
- send.ts
- reset-project.js
- mobile/package.json
- DESIGN.md: 디자인 원칙과 토큰
- runIngest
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
- notices.ts
- cleanText
- timeline.tsx
- applyhome
- probe-apis.mjs
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- merge.ts
- .claude/CLAUDE.md
- supabase/README.md
- reco/src/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- 공고 수집 파이프라인 (M2)
- myhome.ts
- 벤치마크: public-home.com (공공주택알리미)
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 프로젝트 규칙
- gh.ts
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- color.ts
- 수집 누락 점검
- LICENSE-Pretendard.md
- sh.ts
- shared/src/index.ts
- soco.ts
- (home)/index.tsx
- pipeline.ts

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 51 edges
2. `cleanText()` - 48 edges
3. `AppText()` - 46 edges
4. `runIngest()` - 46 edges
5. `ok()` - 36 edges
6. `err()` - 30 edges
7. `parseDate()` - 29 edges
8. `react-native` - 27 edges
9. `Button()` - 26 edges
10. `Result` - 21 edges

## Surprising Connections (you probably didn't know these)
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `자격 판정` --references--> `ok()`  [INFERRED]
  docs/reco.md → supabase/functions/_shared/ingest/types.ts
- `2. 목록 카드 필드 (실제 관찰)` --references--> `count()`  [INFERRED]
  docs/benchmark.md → packages/reco/src/eligibility.ts
- `추천 패키지 (M4)` --references--> `NoticeEligibility`  [INFERRED]
  docs/reco.md → packages/reco/src/types.ts
- `남은 일` --references--> `RecoNotice`  [INFERRED]
  docs/reco.md → packages/reco/src/types.ts

## Import Cycles
- None detected.

## Communities (58 total, 5 thin omitted)

### Community 0 - "ui/index.ts"
Cohesion: 0.14
Nodes (17): expo-font@~58.0.12, expo-router@~58.1.1, expo-splash-screen@~58.0.15, FONTS, Root(), RootLayout(), SHEET, HomeLayout() (+9 more)

### Community 1 - "useTokens"
Cohesion: 0.15
Nodes (40): areaLabel(), Detail(), Match(), NoticeDetailScreen(), prices(), steps(), styles, typeLabel() (+32 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "parseMyhomeResponse"
Cohesion: 0.29
Nodes (7): rentItems, isRecord(), MyhomeItem, parseMyhomeResponse(), items(), rentJson, saleJson

### Community 4 - "extract.ts"
Cohesion: 0.08
Nodes (40): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout (+32 more)

### Community 5 - "elyes.ts"
Cohesion: 0.15
Nodes (23): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+15 more)

### Community 6 - "expo"
Cohesion: 0.08
Nodes (24): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, predictiveBackGestureEnabled, reactCompiler, typedRoutes (+16 more)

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

### Community 11 - "mobile/package.json"
Cohesion: 0.05
Nodes (53): dependencies, expo@~58.1.4, expo-constants@~58.0.16, expo-device@~58.0.5, expo-glass-effect@~58.0.6, expo-haptics@~58.0.8, expo-image@~58.0.19, expo-linking@~58.0.17 (+45 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "runIngest"
Cohesion: 0.06
Nodes (45): ghDetailedIds(), lhDetailedPanIds(), setEligibility(), shDetailedIds(), upsert(), ghPdfCandidates(), lhDetailedPanIds(), setEligibility() (+37 more)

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
Nodes (47): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, StepBody(), styles, toggle() (+39 more)

### Community 19 - "mobile/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, paths, strict, extends, include, @/assets/*, expo/tsconfig.base

### Community 20 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, android, ios, lint, reset-project, start, web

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
Cohesion: 0.09
Nodes (42): close(), POINTS, PushPrimer(), styles, TabsLayout(), AlertCardProps, styles, ButtonProps (+34 more)

### Community 28 - "coverage-audit.ts"
Cohesion: 0.12
Nodes (15): args, DbNotice, dbNotices(), mobileEnv(), Section, sections, since, SKIP_BOARDS (+7 more)

### Community 29 - "data/push.ts"
Cohesion: 0.13
Nodes (28): AlertsSheet(), close(), styles, Alerts(), effectiveOffsets(), EMPTY, enableAlerts(), getPermission() (+20 more)

### Community 32 - "notices.ts"
Cohesion: 0.07
Nodes (42): CATEGORY, REGIONS, SORT_LABEL, STATUS, styles, CategoryFilter, fetchDetail(), fetchPage() (+34 more)

### Community 34 - "cleanText"
Cohesion: 0.12
Nodes (34): ApplyhomeItem, ApplyhomeOp, isApplyhomeRental(), isRecord(), normalizeApplyhome(), parseApplyhomeResponse(), ApplyhomeModel, category() (+26 more)

### Community 35 - "timeline.tsx"
Cohesion: 0.16
Nodes (18): styles, when(), formatKstDateTime(), formatWon(), splitWon(), splitWonRange(), ddayInfo, kstDay() (+10 more)

### Community 36 - "applyhome"
Cohesion: 0.42
Nodes (9): auditElyes(), auditGh(), auditSh(), auditSoco(), board(), day(), form(), report() (+1 more)

### Community 37 - "probe-apis.mjs"
Cohesion: 0.25
Nodes (3): now, probes, results

### Community 38 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.29
Nodes (7): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 40 - "merge.ts"
Cohesion: 0.36
Nodes (11): baseTitle(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections(), mergeNotices() (+3 more)

### Community 43 - "reco/src/index.ts"
Cohesion: 0.05
Nodes (81): EligibilityListProps, 4. 마일스톤, 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트 (+73 more)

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
Cohesion: 0.19
Nodes (28): normalizeGh(), parseGhDetail(), common(), fileKind(), lhCategory(), normalizeLh(), Row, scheduleRounds() (+20 more)

### Community 49 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.33
Nodes (6): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미)

### Community 50 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 51 - "프로젝트 규칙"
Cohesion: 0.50
Nodes (4): graphify, 디자인 (최우선), 문서, 프로젝트 규칙

### Community 52 - "gh.ts"
Cohesion: 0.09
Nodes (29): cell(), GH_BOARDS, GhBoard, GhDetail, ghDetailUrl(), ghKey(), GhListItem, parseGhList() (+21 more)

### Community 53 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 54 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 55 - "수집 누락 점검"
Cohesion: 0.25
Nodes (8): 결과 (2026-12-20, 로컬 DB 749건), 무엇을 대조하나, 보완 후 (2026-12-20, 같은 날), 수집 누락 점검, 해석 (보완 전), applyhome(), auditApplyhome(), squash()

### Community 57 - "sh.ts"
Cohesion: 0.14
Nodes (26): bodySubscription(), fileKind(), ghCategory(), span(), toRound(), fieldKind(), isShRecruit(), KINDS (+18 more)

### Community 59 - "shared/src/index.ts"
Cohesion: 0.13
Nodes (15): ChipProps, styles, PressableScaleProps, transition, ProgressBarProps, styles, cssEase, duration (+7 more)

### Community 61 - "soco.ts"
Cohesion: 0.20
Nodes (19): scheduleRounds(), bulletFields(), ENTITIES, guFromCode(), htmlText(), isoDate(), isRecord(), normalizeSoco() (+11 more)

### Community 63 - "(home)/index.tsx"
Cohesion: 0.36
Nodes (8): greeting(), Home(), Intro(), openNotice(), styles, useRecommendations(), RECO_DISCLAIMER, reasonTags()

### Community 64 - "pipeline.ts"
Cohesion: 0.09
Nodes (35): EligibilityPayload, ApplyhomeSaleOp, contentHash(), stableStringify(), isRecord(), LhBlocks, lhDetailParams(), LhListItem (+27 more)

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 405 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ok()` connect `runIngest` to `pipeline.ts`, `cleanText`, `parseMyhomeResponse`, `elyes.ts`, `reco/src/index.ts`, `공고 수집 파이프라인 (M2)`, `myhome.ts`, `gh.ts`, `soco.ts`?**
  _High betweenness centrality (0.356) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ui/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Why does `추천 패키지 (M4)` connect `reco/src/index.ts` to `notices.ts`, `plan.md`?**
  _High betweenness centrality (0.337) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `useTokens` be split into smaller, more focused modules?**
  _Cohesion score 0.14950166112956811 - nodes in this community are weakly interconnected._
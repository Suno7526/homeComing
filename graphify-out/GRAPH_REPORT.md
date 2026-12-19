# Graph Report - homeComing  (2026-12-20)

## Corpus Check
- 128 files · ~238,096 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 4, .css 2, .example 1)

## Summary
- 815 nodes · 1778 edges · 56 communities (42 shown, 14 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ff97b14a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- explore.tsx
- ok
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- merge.test.ts
- extract.ts
- src/theme.ts
- expo
- 데이터 소스 명세
- package.json
- dependencies
- reset-project.js
- mobile/package.json
- DESIGN.md: 디자인 원칙과 토큰
- runIngest
- compilerOptions
- reco/package.json
- shared/package.json
- compilerOptions
- expo-constants@~58.0.16
- mobile/tsconfig.json
- scripts
- Welcome to your Expo app 👋
- pipeline.test.ts
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- client.ts
- expo-device
- expo-font@~58.0.12
- ingest-pdf/index.ts
- expo-linking@~58.0.17
- lh.ts
- expo-status-bar@~58.0.6
- animated-icon.web.tsx
- react-dom@19.3.0
- @homecoming/shared@*
- expo-web-browser
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- react-native-web@~0.21.4
- react-native-gesture-handler@~3.3.0
- .claude/CLAUDE.md
- supabase/README.md
- rank.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- 공고 수집 파이프라인 (M2)
- pipeline.ts
- 벤치마크: public-home.com (공공주택알리미)
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 프로젝트 규칙
- sh.ts
- gh.ts
- soco.ts
- merge.ts

## God Nodes (most connected - your core abstractions)
1. `runIngest()` - 39 edges
2. `cleanText()` - 34 edges
3. `ok()` - 32 edges
4. `err()` - 26 edges
5. `parseDate()` - 20 edges
6. `Result` - 19 edges
7. `react-native` - 17 edges
8. `normalizeLh()` - 17 edges
9. `ThemedText()` - 16 edges
10. `inferSchedule()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `자격 판정` --references--> `ok()`  [INFERRED]
  docs/reco.md → supabase/functions/_shared/ingest/types.ts
- `2. 목록 카드 필드 (실제 관찰)` --references--> `count()`  [INFERRED]
  docs/benchmark.md → packages/reco/src/eligibility.ts
- `남은 일` --references--> `RecoNotice`  [INFERRED]
  docs/reco.md → packages/reco/src/types.ts
- `4. 마일스톤` --references--> `evaluateEligibility()`  [INFERRED]
  docs/plan.md → packages/reco/src/eligibility.ts

## Import Cycles
- None detected.

## Communities (56 total, 14 thin omitted)

### Community 0 - "explore.tsx"
Cohesion: 0.09
Nodes (48): expo-router@~58.1.1, styles, TabTwoScreen(), getDevMenuHint(), HomeScreen(), styles, TabLayout(), AnimatedIcon() (+40 more)

### Community 1 - "ok"
Cohesion: 0.19
Nodes (17): ghDetailedIds(), lhDetailedPanIds(), setEligibility(), shDetailedIds(), upsert(), ghPdfCandidates(), setEligibility(), isRecord() (+9 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "merge.test.ts"
Cohesion: 0.08
Nodes (21): now, probes, results, contentHash(), stableStringify(), LhListItem, detail, listItems() (+13 more)

### Community 4 - "extract.ts"
Cohesion: 0.08
Nodes (40): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout (+32 more)

### Community 5 - "src/theme.ts"
Cohesion: 0.09
Nodes (22): channel(), contrastRatio(), parseHex(), relativeLuminance(), duration, ease, pressScale, spring (+14 more)

### Community 6 - "expo"
Cohesion: 0.08
Nodes (24): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, predictiveBackGestureEnabled, reactCompiler, typedRoutes (+16 more)

### Community 7 - "데이터 소스 명세"
Cohesion: 0.10
Nodes (20): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+12 more)

### Community 8 - "package.json"
Cohesion: 0.12
Nodes (20): devDependencies, jest@^29.7.0, ts-jest@^29.2.5, @types/jest@^29.5.14, typescript@~6.0.3, unpdf@^3.1.0, typescript, name (+12 more)

### Community 9 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, expo-image@~58.0.19, expo-splash-screen@~58.0.15, expo-symbols@~58.0.5, @expo/ui@~58.2.0, @homecoming/reco@*, react@19.3.0, react-native@0.88.2 (+6 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "mobile/package.json"
Cohesion: 0.12
Nodes (17): expo@~58.1.4, expo-glass-effect@~58.0.6, expo-system-ui@~58.0.7, react-native-screens@~4.31.0, devDependencies, @types/react@~19.3.0, typescript@~6.0.3, typescript (+9 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "runIngest"
Cohesion: 0.19
Nodes (9): ApiClient, IngestOptions, IngestStore, mapPool(), pickForDetail(), runGhPdf(), runIngest(), Result (+1 more)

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

### Community 19 - "mobile/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, paths, strict, extends, include, @/assets/*, expo/tsconfig.base

### Community 20 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, android, ios, lint, reset-project, start, web

### Community 21 - "Welcome to your Expo app 👋"
Cohesion: 0.29
Nodes (6): Get a fresh project, Get started, Join the community, Learn more, Other setup steps, Welcome to your Expo app 👋

### Community 22 - "pipeline.test.ts"
Cohesion: 0.18
Nodes (13): kst(), lhWindow(), myhomeWindow(), pad(), Call, eligibilityStore(), emptyLh, emptyMyhome (+5 more)

### Community 23 - "AGENTS.md"
Cohesion: 0.33
Nodes (5): Building with EAS, Commands, Expo has changed — do not trust your training data, Navigation & Routing, Rules

### Community 25 - "reco/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 26 - "shared/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 27 - "client.ts"
Cohesion: 0.15
Nodes (15): ApiClientOptions, BYTE_HOSTS, createApiClient(), call(), getBytes(), once(), EndpointName, ENDPOINTS (+7 more)

### Community 30 - "ingest-pdf/index.ts"
Cohesion: 0.20
Nodes (5): lhDetailedPanIds(), upsert(), intIn(), safeEqual(), PdfCandidate

### Community 32 - "lh.ts"
Cohesion: 0.20
Nodes (30): ApplyhomeItem, ApplyhomeOp, isApplyhomeRental(), normalizeApplyhome(), ps, urbty, toRounds(), yearMonth() (+22 more)

### Community 34 - "animated-icon.web.tsx"
Cohesion: 0.20
Nodes (6): react-native-reanimated@4.7.1, glowKeyframe, keyframe, logoKeyframe, styles, react-native-reanimated

### Community 38 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.20
Nodes (10): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림), 마일스톤마다 거치는 게이트 (+2 more)

### Community 43 - "rank.ts"
Cohesion: 0.06
Nodes (79): 4. 마일스톤, 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정 (+71 more)

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.29
Nodes (7): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 공공데이터 제공신청서 초안 (3건), 공통 문구 (세 건에 같이 사용), 제출 후, 진행 기록

### Community 47 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.29
Nodes (7): 공고 수집 파이프라인 (M2), 구조, 규칙, 남은 일, 로컬 실행, 배포 (사용자 확인 후), 호출량과 실행 시간 (2026-12-19 로컬 실측)

### Community 48 - "pipeline.ts"
Cohesion: 0.09
Nodes (34): EligibilityPayload, GH_BOARDS, GhBoard, GhDetail, common(), fileKind(), LhBlocks, lhCategory() (+26 more)

### Community 49 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.33
Nodes (6): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미)

### Community 50 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 51 - "프로젝트 규칙"
Cohesion: 0.50
Nodes (4): graphify, 디자인 (최우선), 문서, 프로젝트 규칙

### Community 52 - "sh.ts"
Cohesion: 0.14
Nodes (25): bodySubscription(), fileKind(), span(), toRound(), fieldKind(), isShRecruit(), KINDS, looseSubscription() (+17 more)

### Community 53 - "gh.ts"
Cohesion: 0.17
Nodes (20): cell(), GH_BASE, ghCategory(), ghDetailUrl(), ghKey(), GhListItem, normalizeGh(), parseGhDetail() (+12 more)

### Community 54 - "soco.ts"
Cohesion: 0.20
Nodes (18): bulletFields(), ENTITIES, guFromCode(), isoDate(), isRecord(), normalizeSoco(), pad(), parseSocoList() (+10 more)

### Community 55 - "merge.ts"
Cohesion: 0.36
Nodes (11): baseTitle(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections(), mergeNotices() (+3 more)

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 327 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ok()` connect `ok` to `lh.ts`, `rank.ts`, `runIngest`, `공고 수집 파이프라인 (M2)`, `pipeline.ts`, `pipeline.test.ts`, `soco.ts`, `client.ts`, `ingest-pdf/index.ts`?**
  _High betweenness centrality (0.193) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `explore.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08671328671328671 - nodes in this community are weakly interconnected._
- **Why does `추천 패키지 (M4)` connect `rank.ts` to `plan.md`?**
  _High betweenness centrality (0.136) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
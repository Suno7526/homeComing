# Graph Report - homeComing  (2026-12-19)

## Corpus Check
- 95 files · ~47,540 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 4, .css 2, .example 1)

## Summary
- 587 nodes · 1126 edges · 56 communities (37 shown, 19 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `084cffae`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- explore.tsx
- pipeline.ts
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- lh.ts
- types.ts
- src/theme.ts
- expo
- 데이터 소스 명세
- package.json
- dependencies
- reset-project.js
- mobile/package.json
- DESIGN.md: 디자인 원칙과 토큰
- merge.ts
- compilerOptions
- reco/package.json
- shared/package.json
- compilerOptions
- animated-icon.web.tsx
- mobile/tsconfig.json
- scripts
- Welcome to your Expo app 👋
- merge.test.ts
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- expo
- expo-device
- expo-font@~58.0.12
- expo-glass-effect@~58.0.6
- expo-linking@~58.0.17
- soco.ts
- expo-status-bar@~58.0.6
- expo-system-ui@~58.0.7
- @expo/ui@~58.2.0
- expo-web-browser
- ok
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- react-native-screens@~4.31.0
- react-native-worklets
- .claude/CLAUDE.md
- supabase/README.md
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- 공고 수집 파이프라인 (M2)
- parseMyhomeResponse
- 벤치마크: public-home.com (공공주택알리미)
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 프로젝트 규칙
- applyhome.test.ts
- expo-constants@~58.0.16
- @homecoming/reco@*
- react-native-reanimated

## God Nodes (most connected - your core abstractions)
1. `cleanText()` - 27 edges
2. `runIngest()` - 23 edges
3. `ok()` - 21 edges
4. `err()` - 18 edges
5. `react-native` - 17 edges
6. `normalizeLh()` - 17 edges
7. `ThemedText()` - 16 edges
8. `parseDate()` - 16 edges
9. `ThemedView()` - 15 edges
10. `normalizeMyhome()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `fakeStore()` --calls--> `ok()`  [EXTRACTED]
  supabase/functions/_shared/ingest/pipeline.test.ts → supabase/functions/_shared/ingest/types.ts
- `parseApplyhomeResponse()` --calls--> `cleanText()`  [EXTRACTED]
  supabase/functions/_shared/ingest/applyhome.ts → supabase/functions/_shared/ingest/parse.ts
- `runIngest()` --calls--> `parseApplyhomeResponse()`  [EXTRACTED]
  supabase/functions/_shared/ingest/pipeline.ts → supabase/functions/_shared/ingest/applyhome.ts
- `runIngest()` --calls--> `normalizeApplyhome()`  [EXTRACTED]
  supabase/functions/_shared/ingest/pipeline.ts → supabase/functions/_shared/ingest/applyhome.ts

## Import Cycles
- None detected.

## Communities (56 total, 19 thin omitted)

### Community 0 - "explore.tsx"
Cohesion: 0.08
Nodes (50): expo-router@~58.1.1, expo-splash-screen@~58.0.15, styles, TabTwoScreen(), getDevMenuHint(), HomeScreen(), styles, TabLayout() (+42 more)

### Community 1 - "pipeline.ts"
Cohesion: 0.12
Nodes (25): ApiClient, LhBlocks, lhDetailParams(), IngestOptions, IngestStats, IngestStore, kst(), lhWindow() (+17 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "lh.ts"
Cohesion: 0.18
Nodes (36): ApplyhomeOp, isApplyhomeRental(), normalizeApplyhome(), toRounds(), yearMonth(), common(), fileKind(), lhCategory() (+28 more)

### Community 4 - "types.ts"
Cohesion: 0.12
Nodes (16): ApiClientOptions, EndpointName, ENDPOINTS, KEY_PARAM, normalizeServiceKey(), retryable(), xmlErrorMessage(), FileKind (+8 more)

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
Cohesion: 0.13
Nodes (18): devDependencies, jest@^29.7.0, ts-jest@^29.2.5, @types/jest@^29.5.14, typescript@~6.0.3, typescript, name, private (+10 more)

### Community 9 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, expo-image@~58.0.19, expo-symbols@~58.0.5, @homecoming/shared@*, react@19.3.0, react-dom@19.3.0, react-native@0.88.2, react-native-gesture-handler@~3.3.0 (+6 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "mobile/package.json"
Cohesion: 0.24
Nodes (9): devDependencies, @types/react@~19.3.0, typescript@~6.0.3, typescript, main, name, private, version (+1 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "merge.ts"
Cohesion: 0.16
Nodes (14): now, probes, results, baseTitle(), dedupe(), enrich(), fill(), isNewer() (+6 more)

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

### Community 18 - "animated-icon.web.tsx"
Cohesion: 0.25
Nodes (4): glowKeyframe, keyframe, logoKeyframe, styles

### Community 19 - "mobile/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, paths, strict, extends, include, @/assets/*, expo/tsconfig.base

### Community 20 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, android, ios, lint, reset-project, start, web

### Community 21 - "Welcome to your Expo app 👋"
Cohesion: 0.29
Nodes (6): Get a fresh project, Get started, Join the community, Learn more, Other setup steps, Welcome to your Expo app 👋

### Community 22 - "merge.test.ts"
Cohesion: 0.14
Nodes (18): contentHash(), stableStringify(), isRecord(), LhListItem, parseLhBlocks(), parseLhList(), detail, listItems() (+10 more)

### Community 23 - "AGENTS.md"
Cohesion: 0.33
Nodes (5): Building with EAS, Commands, Expo has changed — do not trust your training data, Navigation & Routing, Rules

### Community 25 - "reco/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 26 - "shared/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 32 - "soco.ts"
Cohesion: 0.17
Nodes (21): bulletFields(), ENTITIES, GU, guFromCode(), htmlText(), isoDate(), isRecord(), normalizeSoco() (+13 more)

### Community 37 - "ok"
Cohesion: 0.23
Nodes (10): lhDetailedPanIds(), upsert(), isRecord(), parseApplyhomeResponse(), createApiClient(), call(), once(), fakeClient() (+2 more)

### Community 38 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.18
Nodes (11): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 4. 마일스톤, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림) (+3 more)

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.25
Nodes (7): GH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.29
Nodes (7): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 공공데이터 제공신청서 초안 (3건), 공통 문구 (세 건에 같이 사용), 제출 후, 진행 기록

### Community 47 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.29
Nodes (7): 공고 수집 파이프라인 (M2), 구조, 규칙, 남은 일, 로컬 실행, 배포 (사용자 확인 후), 호출량과 실행 시간 (2026-12-19 로컬 실측)

### Community 48 - "parseMyhomeResponse"
Cohesion: 0.33
Nodes (6): isRecord(), MyhomeItem, parseMyhomeResponse(), items(), rentJson, saleJson

### Community 49 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.33
Nodes (6): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미)

### Community 50 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 51 - "프로젝트 규칙"
Cohesion: 0.50
Nodes (4): graphify, 디자인 (최우선), 문서, 프로젝트 규칙

### Community 52 - "applyhome.test.ts"
Cohesion: 0.50
Nodes (3): ApplyhomeItem, ps, urbty

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 272 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ok()` connect `ok` to `soco.ts`, `pipeline.ts`, `lh.ts`, `types.ts`, `공고 수집 파이프라인 (M2)`, `parseMyhomeResponse`, `merge.test.ts`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `explore.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08296751536435469 - nodes in this community are weakly interconnected._
- **Why does `공고 수집 파이프라인 (M2)` connect `공고 수집 파이프라인 (M2)` to `plan.md`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Should `pipeline.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12298387096774194 - nodes in this community are weakly interconnected._
- **Why does `구조` connect `공고 수집 파이프라인 (M2)` to `ok`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
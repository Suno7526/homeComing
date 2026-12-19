# Graph Report - homeComing  (2026-12-19)

## Corpus Check
- 85 files · ~38,041 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 4, .css 2, .example 1)

## Summary
- 537 nodes · 973 edges · 44 communities (26 shown, 18 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `37e390f8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- explore.tsx
- pipeline.ts
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- lh.ts
- client.ts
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
- probe-apis.mjs
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- expo
- expo-device
- expo-font@~58.0.12
- expo-glass-effect@~58.0.6
- expo-linking@~58.0.17
- expo-splash-screen
- expo-status-bar@~58.0.6
- expo-system-ui@~58.0.7
- @expo/ui@~58.2.0
- expo-web-browser
- @homecoming/shared@*
- react-native-gesture-handler@~3.3.0
- react-native-screens@~4.31.0
- react-native-worklets
- .claude/CLAUDE.md
- supabase/README.md

## God Nodes (most connected - your core abstractions)
1. `runIngest()` - 19 edges
2. `cleanText()` - 18 edges
3. `react-native` - 17 edges
4. `normalizeLh()` - 17 edges
5. `ThemedText()` - 16 edges
6. `ok()` - 16 edges
7. `ThemedView()` - 15 edges
8. `normalizeMyhome()` - 15 edges
9. `expo` - 13 edges
10. `err()` - 13 edges

## Surprising Connections (you probably didn't know these)
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `parseLhBlocks()` --calls--> `err()`  [EXTRACTED]
  supabase/functions/_shared/ingest/lh.ts → supabase/functions/_shared/ingest/types.ts
- `parseLhBlocks()` --calls--> `ok()`  [EXTRACTED]
  supabase/functions/_shared/ingest/lh.ts → supabase/functions/_shared/ingest/types.ts
- `parseLhList()` --calls--> `ok()`  [EXTRACTED]
  supabase/functions/_shared/ingest/lh.ts → supabase/functions/_shared/ingest/types.ts
- `runIngest()` --calls--> `normalizeLh()`  [EXTRACTED]
  supabase/functions/_shared/ingest/pipeline.ts → supabase/functions/_shared/ingest/lh.ts

## Import Cycles
- None detected.

## Communities (44 total, 18 thin omitted)

### Community 0 - "explore.tsx"
Cohesion: 0.09
Nodes (48): expo-router@~58.1.1, styles, TabTwoScreen(), getDevMenuHint(), HomeScreen(), styles, TabLayout(), AnimatedIcon() (+40 more)

### Community 1 - "pipeline.ts"
Cohesion: 0.07
Nodes (46): ApiClient, contentHash(), stableStringify(), isRecord(), LhBlocks, lhCategory(), lhDetailParams(), LhListItem (+38 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.05
Nodes (41): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+33 more)

### Community 3 - "lh.ts"
Cohesion: 0.14
Nodes (41): common(), fileKind(), normalizeLh(), Row, scheduleRounds(), supplyRows(), toFiles(), toHouseTypes() (+33 more)

### Community 4 - "client.ts"
Cohesion: 0.09
Nodes (24): 공고 수집 파이프라인 (M2), 구조, 규칙, 남은 일, 로컬 실행, 배포 (사용자 확인 후), 호출량과 실행 시간 (2026-12-19 로컬 실측), lhDetailedPanIds() (+16 more)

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
Nodes (14): dependencies, expo-constants@~58.0.16, expo-image@~58.0.19, expo-symbols@~58.0.5, @homecoming/reco@*, react@19.3.0, react-dom@19.3.0, react-native@0.88.2 (+6 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "mobile/package.json"
Cohesion: 0.20
Nodes (11): react-native-web@~0.21.4, devDependencies, @types/react@~19.3.0, typescript@~6.0.3, typescript, main, name, private (+3 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "merge.ts"
Cohesion: 0.36
Nodes (11): baseTitle(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections(), mergeNotices() (+3 more)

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

### Community 22 - "probe-apis.mjs"
Cohesion: 0.29
Nodes (3): now, probes, results

### Community 23 - "AGENTS.md"
Cohesion: 0.33
Nodes (5): Building with EAS, Commands, Expo has changed — do not trust your training data, Navigation & Routing, Rules

### Community 25 - "reco/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

### Community 26 - "shared/tsconfig.json"
Cohesion: 0.50
Nodes (3): extends, include, ../../tsconfig.base.json

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 256 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ok()` connect `client.ts` to `pipeline.ts`, `lh.ts`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `explore.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08671328671328671 - nodes in this community are weakly interconnected._
- **Why does `공고 수집 파이프라인 (M2)` connect `client.ts` to `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Should `pipeline.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06533575317604355 - nodes in this community are weakly interconnected._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.045068027210884355 - nodes in this community are weakly interconnected._
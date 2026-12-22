# Graph Report - homeComing  (2026-12-22)

## Corpus Check
- 310 files · ~360,122 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .otf 5, (none) 4, .example 2)

## Summary
- 1966 nodes · 5129 edges · 121 communities (96 shown, 25 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 91 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `80f020dd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/_layout.tsx
- [id].tsx
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- cleanText
- extract.ts
- elyes.ts
- expo
- coverage-audit.ts
- package.json
- send.ts
- reset-project.js
- dependencies
- DESIGN.md: 디자인 원칙과 토큰
- cleanText
- compilerOptions
- reco/package.json
- shared/package.json
- compilerOptions
- (me)/index.tsx
- mobile/tsconfig.json
- scripts
- Welcome to your Expo app 👋
- devDependencies
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- shared/src/index.ts
- steps
- data/push.ts
- merge.test.ts
- src/testing.ts
- 개인정보 처리방침
- mobile/package.json
- notices.ts
- 데이터 소스 명세
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- recommend.ts
- data/behavior.ts
- merge.ts
- .claude/CLAUDE.md
- supabase/README.md
- delete-account/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- region.ts
- eligibility.ts
- areaView
- app/_layout.tsx
- 프로젝트 규칙
- ok
- myhome-web.test.ts
- prod-secrets.mjs
- elyes-ocr.ts
- LICENSE-Pretendard.md
- sh.ts
- steps
- (home)/index.tsx
- compare.tsx
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- Result
- runIngest
- sh-ocr.ts
- gh.ts
- 03-personalize-toggle.yaml
- expo-image@~58.0.19
- competition.ts
- expo-splash-screen
- reco/src/index.ts
- data/profile.ts
- 04-onboarding-answer.yaml
- amounts.ts
- src/calendar.ts
- juso.ts
- export-privacy.mjs
- config.yaml
- cluster.ts
- 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고)
- expo-device
- groups.ts
- expo-linking@~58.0.17
- react-native-screens@~4.31.0
- pdf-amounts.ts
- client.ts
- labels.ts
- soco.ts
- files.ts
- ref_node_fs
- .maestro/README.md
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- MapCanvas
- 공고 수집 파이프라인 (M2)
- color.ts
- src/behavior.ts
- expo-status-bar@~58.0.6
- expo-notifications
- 추천 패키지 (M4)
- run.mjs
- expo-symbols
- expo-system-ui@~58.0.7
- elyes-ocr/package.json
- @expo/ui@~58.2.0
- rank.ts
- react-native-gesture-handler@~3.3.0
- design.tsx
- @supabase/supabase-js
- score.ts
- pdf-areas.ts
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- push-primer.tsx
- 롯데 엘리스 (2026-12-20)
- expo-constants
- expo-glass-effect@~58.0.6
- @homecoming/reco@*
- @homecoming/shared@*
- react-native-web@~0.21.4

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 83 edges
2. `AppText()` - 76 edges
3. `ok()` - 75 edges
4. `cleanText()` - 63 edges
5. `err()` - 55 edges
6. `runIngest()` - 50 edges
7. `react-native` - 42 edges
8. `Button()` - 39 edges
9. `Result` - 39 edges
10. `parseDate()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `2. iOS 느낌을 내는 방법` --references--> `Icon()`  [INFERRED]
  DESIGN.md → apps/mobile/src/ui/icon.tsx
- `롯데 엘리스 OCR (2026-12-21)` --references--> `elyesScheduleCells()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/elyes-ocr.ts
- `단지 짝짓기 (LH ↔ 마이홈)` --references--> `pairUnits()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/merge.ts
- `공고문 PDF 금액표 (2026-12-21)` --references--> `runAmountPdf()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/pipeline.ts
- `SH 공고문 OCR (2026-12-22)` --references--> `agreedRentRows()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/sh-ocr.ts

## Import Cycles
- None detected.

## Communities (121 total, 25 thin omitted)

### Community 0 - "app/_layout.tsx"
Cohesion: 0.18
Nodes (10): styles, TONES, WEEK, HomeLayout(), TabsLayout(), MeLayout(), NoticesLayout(), SavedLayout() (+2 more)

### Community 1 - "[id].tsx"
Cohesion: 0.11
Nodes (61): CalendarScreen(), areaLabel(), BookmarkButton(), Chance(), CHANCE_STEPS, CHANCE_TONE, chanceBasis(), Detail() (+53 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "cleanText"
Cohesion: 0.11
Nodes (52): ApplyhomeItem, ApplyhomeOp, ApplyhomeRentModel, isApplyhomeRental(), normalizeApplyhome(), ApplyhomeModel, category(), dropCoveredByLh() (+44 more)

### Community 4 - "extract.ts"
Cohesion: 0.10
Nodes (36): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), Label (+28 more)

### Community 5 - "elyes.ts"
Cohesion: 0.15
Nodes (23): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+15 more)

### Community 6 - "expo"
Cohesion: 0.06
Nodes (34): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, usesNonExemptEncryption (+26 more)

### Community 7 - "coverage-audit.ts"
Cohesion: 0.10
Nodes (28): args, auditApplyhome(), auditElyes(), auditGh(), auditSoco(), board(), day(), DbNotice (+20 more)

### Community 8 - "package.json"
Cohesion: 0.11
Nodes (21): devDependencies, jest@^29.7.0, ts-jest@^29.2.5, @types/jest@^29.5.14, typescript@~6.0.3, unpdf@^3.1.0, typescript, unpdf (+13 more)

### Community 9 - "send.ts"
Cohesion: 0.11
Nodes (20): ANDROID_CHANNEL, buildMessages(), chunks(), clip(), deadToken(), DuePush, ExpoClient, ExpoMessage (+12 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "dependencies"
Cohesion: 0.12
Nodes (16): dependencies, expo-build-properties@~58.0.12, expo-font@~58.0.12, expo-haptics@~58.0.8, expo-router@~58.1.1, react@19.3.0, react-native@0.88.2, @react-native-async-storage/async-storage@2.2.0 (+8 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.17
Nodes (12): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 4. 핵심 화면의 시각 방향, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트 (+4 more)

### Community 13 - "cleanText"
Cohesion: 0.12
Nodes (32): byLabel(), common(), fileKind(), isRecord(), lhCategory(), lhCorrections(), lhDetailParams(), LhListItem (+24 more)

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

### Community 18 - "(me)/index.tsx"
Cohesion: 0.11
Nodes (35): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, StepBody(), styles, toggle() (+27 more)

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

### Community 27 - "shared/src/index.ts"
Cohesion: 0.06
Nodes (69): styles, AlertCardProps, styles, ButtonProps, look, styles, ChipProps, styles (+61 more)

### Community 28 - "steps"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, NODE_NO_WARNINGS, OCR_LIMIT, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, limit (+24 more)

### Community 29 - "data/push.ts"
Cohesion: 0.13
Nodes (28): AlertsSheet(), close(), styles, Alerts(), effectiveOffsets(), EMPTY, enableAlerts(), getPermission() (+20 more)

### Community 30 - "merge.test.ts"
Cohesion: 0.15
Nodes (16): items(), contentHash(), stableStringify(), lhItem, lhItems, myhome, myNotice, overlapPan (+8 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.36
Nodes (8): p, eligibility(), events(), notice(), NOW, profile(), youth, youthRule

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): expo@~58.1.4, expo-web-browser@~58.1.0, react-dom@19.3.0, react-native-maps@1.29.11, main, name, private, version (+4 more)

### Community 34 - "notices.ts"
Cohesion: 0.09
Nodes (28): CATEGORY, DEPOSITS, NO_FILTER, REGIONS, SORT, STATUS, styles, toChanceRow() (+20 more)

### Community 35 - "데이터 소스 명세"
Cohesion: 0.12
Nodes (18): 무엇을 대조하나, 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견) (+10 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.14
Nodes (16): ACCENT, cover(), DOT, glyph(), here, HOUSE, lightBlock, mix() (+8 more)

### Community 38 - "recommend.ts"
Cohesion: 0.15
Nodes (23): CardTag, fetchChances(), withChances(), fetchCards(), fetchMap(), MapData, State, fetchPage() (+15 more)

### Community 39 - "data/behavior.ts"
Cohesion: 0.19
Nodes (14): BehaviorState, EventRow, fetchPreferences(), listeners, loadEnabled(), num(), useBehavior(), usePersonalize() (+6 more)

### Community 40 - "merge.ts"
Cohesion: 0.24
Nodes (15): baseTitle(), complexCore(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections() (+7 more)

### Community 43 - "delete-account/index.ts"
Cohesion: 0.24
Nodes (3): AccountDeps, AccountResult, runDeleteAccount()

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.22
Nodes (9): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 4~6. 광역 지방공사 (광주·전남·강원) — 2026-12-21 추가, 7. 한국토지주택공사 (LH) 매입임대 공급대상 주택목록 — 2026-12-22 추가, 공공데이터 제공신청서 초안 (7건), 공통 문구 (모든 건에 같이 사용), 제출 후 (+1 more)

### Community 47 - "region.ts"
Cohesion: 0.30
Nodes (10): matchRegion(), normalizeSido(), parseRegion(), Region, RegionMatch, SHORT, shortSido(), SIDO (+2 more)

### Community 48 - "eligibility.ts"
Cohesion: 0.25
Nodes (16): bracketLevel(), Config, eok(), evaluateRule(), kstYear(), possibleAges(), smallHouseholdPlus(), STATUS_RANK (+8 more)

### Community 50 - "app/_layout.tsx"
Cohesion: 0.18
Nodes (14): FONTS, Root(), RootLayout(), SHEET, useBackToExit(), APPEARANCE_OPTIONS, AppearanceMode, apply() (+6 more)

### Community 51 - "프로젝트 규칙"
Cohesion: 0.40
Nodes (5): graphify, 디자인 (최우선), 문서, 제품 핵심 원칙 (모든 작업의 기준), 프로젝트 규칙

### Community 52 - "ok"
Cohesion: 0.06
Nodes (54): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), locorpDetailedIds(), setEligibility(), shDetailedIds(), upsert() (+46 more)

### Community 53 - "myhome-web.test.ts"
Cohesion: 0.21
Nodes (8): parseMyhomeAmounts(), positive(), getText(), myhomeAmountCandidates(), rent, setMyhomeAmounts(), MyhomeAmountStore, runMyhomeAmounts()

### Community 54 - "prod-secrets.mjs"
Cohesion: 0.20
Nodes (6): check, dir, lines, missing, NAMES, ref

### Community 55 - "elyes-ocr.ts"
Cohesion: 0.18
Nodes (23): cellLines(), Columns, dayNum(), ElyesOcrResult, ElyesOcrUnit, elyesScheduleCells(), isMoney(), isoDate() (+15 more)

### Community 57 - "sh.ts"
Cohesion: 0.10
Nodes (32): auditSh(), holdout, holdoutResults, labels, load(), noticeView(), results, score() (+24 more)

### Community 58 - "steps"
Cohesion: 0.06
Nodes (33): runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group, default, description (+25 more)

### Community 59 - "(home)/index.tsx"
Cohesion: 0.08
Nodes (44): area(), bestIndex(), CompareScreen(), ELIGIBILITY_LABEL, Line, styles, easeOut, MapScreen() (+36 more)

### Community 60 - "compare.tsx"
Cohesion: 0.12
Nodes (24): steps(), started(), styles, Timeline(), when(), formatKstDateTime(), formatWon(), splitWon() (+16 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 64 - "Result"
Cohesion: 0.13
Nodes (6): ApiClient, IngestOptions, IngestStore, runGhPdf(), runWinnerPdf(), Result

### Community 65 - "runIngest"
Cohesion: 0.10
Nodes (44): EligibilityPayload, ApplyhomeSaleOp, LhBlocks, lhRankText(), dayNum(), isLocorpRecruit(), isRecord(), LOCORP_BOARDS (+36 more)

### Community 66 - "sh-ocr.ts"
Cohesion: 0.23
Nodes (17): get(), ocrNotice(), openPreview(), pageImage(), agreedRentRows(), between(), digits(), hasRentTable() (+9 more)

### Community 67 - "gh.ts"
Cohesion: 0.09
Nodes (35): EndpointName, bodySubscription(), cell(), fileKind(), GhDetail, ghDetailUrl(), ghKey(), GhListItem (+27 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 70 - "competition.ts"
Cohesion: 0.12
Nodes (23): CANC_KINDS, CompetitionCandidate, competitionOp, CompetitionRow, CompetitionStats, CompetitionStore, CompetitionWrite, isRecord() (+15 more)

### Community 72 - "reco/src/index.ts"
Cohesion: 0.27
Nodes (9): CHANCE_LABEL, chanceLevel, ChanceResult, ChanceRow, chanceTag(), estimateChance(), rateOf(), now (+1 more)

### Community 73 - "data/profile.ts"
Cohesion: 0.15
Nodes (15): resetCollections(), COLUMNS, deleteMyData(), fromRow(), listeners, load(), ProfileState, saveProfile() (+7 more)

### Community 74 - "04-onboarding-answer.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 75 - "amounts.ts"
Cohesion: 0.14
Nodes (22): fillWebAmounts(), 마이홈포털 상세 화면에서 주택형별 금액 읽기 (2026-12-22), amountRange, areaNear(), GROUP_WORDS, groupWords(), lines(), nameScore() (+14 more)

### Community 76 - "src/calendar.ts"
Cohesion: 0.18
Nodes (17): fetchMonth(), MonthState, Row, useCalendarMonth(), RoundRow, CalendarEvent, calendarEvents(), CalendarRound (+9 more)

### Community 77 - "juso.ts"
Cohesion: 0.12
Nodes (25): addressTarget, geocodeQuery(), withoutRenamedGu(), createJusoGeocoder(), call(), coordOf(), geocode(), search() (+17 more)

### Community 78 - "export-privacy.mjs"
Cohesion: 0.22
Nodes (7): dest, here, left, lines, md, p, src

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 80 - "cluster.ts"
Cohesion: 0.21
Nodes (12): cellSize(), Cluster, CLUSTER_COLUMNS, clusterPoints(), homeCount(), KOREA_REGION, MapPoint, MapPointRow (+4 more)

### Community 81 - "공고 정보 채움률 (2026-12-21, 앱에 보이는 공고)"
Cohesion: 0.12
Nodes (16): LH 매입임대 공급 지역 (2026-12-21), LH 위치 보완 (2026-12-21), 결과 (2026-12-20, 로컬 DB 749건), 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고), 금액·자격·SH OCR (2026-12-22), 금액 채움률 정정과 주택형별 금액 (2026-12-22), 당첨자 발표일: 공고문 PDF 읽기 (2026-12-22), 매일 자동 점검 (2026-12-21) (+8 more)

### Community 83 - "groups.ts"
Cohesion: 0.11
Nodes (14): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미), count(), Grouped (+6 more)

### Community 86 - "pdf-amounts.ts"
Cohesion: 0.12
Nodes (28): amountTokens(), areaOfSum(), at(), DEPOSIT_RANGE, inRange(), multiplierOf(), NAME, nameOf() (+20 more)

### Community 87 - "client.ts"
Cohesion: 0.15
Nodes (15): JusoGeocoderOptions, ApiClientOptions, BYTE_HOSTS, createApiClient(), call(), getBytes(), once(), ENDPOINTS (+7 more)

### Community 88 - "labels.ts"
Cohesion: 0.39
Nodes (7): areasLabel(), homeTypeFilter(), regionLabel(), ROUND_LABEL, SIDO, sidoNames(), sidoShort()

### Community 89 - "soco.ts"
Cohesion: 0.27
Nodes (14): bulletFields(), ENTITIES, guFromCode(), isoDate(), normalizeSoco(), pad(), parseSocoRange(), roundKind() (+6 more)

### Community 90 - "files.ts"
Cohesion: 0.29
Nodes (7): EXTRA_FILE_GROUPS, FILE_GROUP_LABEL, fileGroup, fileLabel(), FileLike, splitFiles(), TYPE_NAME

### Community 91 - "ref_node_fs"
Cohesion: 0.29
Nodes (3): now, probes, results

### Community 93 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.29
Nodes (7): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 94 - "MapCanvas"
Cohesion: 0.20
Nodes (11): Bubble(), CountMarker(), MapCanvas, MapCanvasHandle, MapCanvasProps, MapMarker, styles, MapCanvas (+3 more)

### Community 95 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.14
Nodes (14): 공고 수집 파이프라인 (M2), 공고문 PDF 금액표 (2026-12-21), 광역 지방공사 임대 게시판 (2026-12-20), 구조, 규칙, 남은 일, 누락 점검, 단지 짝짓기 (LH ↔ 마이홈) (+6 more)

### Community 96 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 97 - "src/behavior.ts"
Cohesion: 0.25
Nodes (12): band(), behaviorMultiplier(), behaviorReason(), buildPreferences(), Config, DIMS, noticeFeatures(), REASON (+4 more)

### Community 100 - "추천 패키지 (M4)"
Cohesion: 0.22
Nodes (10): 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정, RecoEvent (+2 more)

### Community 101 - "run.mjs"
Cohesion: 0.21
Nodes (20): sharp, GAP_MS, rpc(), run(), sleep(), tesseract(), UA, prepareForOcr() (+12 more)

### Community 104 - "elyes-ocr/package.json"
Cohesion: 0.19
Nodes (12): @napi-rs/canvas, pdfjs-dist, dependencies, @napi-rs/canvas@^1.2.1, pdfjs-dist@^6.5.438, sharp@0.34.5, unpdf@^3.1.0, description (+4 more)

### Community 106 - "rank.ts"
Cohesion: 0.12
Nodes (22): EligibilityListProps, BEHAVIOR_REASONS, FIELD_LABEL, GROUP_LABEL, RECO_DISCLAIMER, STATUS_LINE, STATUS_ORDER, activityTags() (+14 more)

### Community 108 - "design.tsx"
Cohesion: 0.29
Nodes (7): FILTERS, inDays(), sampleNotices(), styles, SWATCHES, TYPE_SAMPLES, NoticeCardData

### Community 110 - "score.ts"
Cohesion: 0.25
Nodes (15): 4. 마일스톤, evaluateEligibility(), eligibilityLines(), rankNotices(), areaFit(), budgetFit(), clamp01(), Config (+7 more)

### Community 111 - "pdf-areas.ts"
Cohesion: 0.19
Nodes (15): areaSigungu(), seoulGu(), areasFromListCells(), areasFromNoticeText(), FULL_ADDRESS, inflateRaw(), LIST_CELL, ranked() (+7 more)

### Community 112 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 113 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 114 - "push-primer.tsx"
Cohesion: 0.47
Nodes (5): close(), POINTS, PushPrimer(), styles, requestPermission()

### Community 115 - "롯데 엘리스 (2026-12-20)"
Cohesion: 0.50
Nodes (4): SH 공고문 OCR (2026-12-22), 그림 표 OCR: 청년안심주택 (2026-12-22), 롯데 엘리스 (2026-12-20), 롯데 엘리스 OCR (2026-12-21)

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 641 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `체크리스트` connect `[id].tsx` to `src/behavior.ts`, `cleanText`, `recommend.ts`, `data/behavior.ts`, `rank.ts`, `juso.ts`, `compare.tsx`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`?**
  _High betweenness centrality (0.326) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `[id].tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10855094726062468 - nodes in this community are weakly interconnected._
- **Why does `runLocorpPdf()` connect `cleanText` to `Result`, `runIngest`, `[id].tsx`, `extract.ts`, `ok`, `공고 수집 파이프라인 (M2)`?**
  _High betweenness centrality (0.264) - this node is a cross-community bridge._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Why does `AppText()` connect `[id].tsx` to `app/_layout.tsx`, `notices.ts`, `(home)/index.tsx`, `design.tsx`, `(me)/index.tsx`, `push-primer.tsx`, `shared/src/index.ts`, `compare.tsx`, `data/push.ts`, `MapCanvas`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
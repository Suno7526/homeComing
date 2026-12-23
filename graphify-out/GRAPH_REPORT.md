# Graph Report - homeComing  (2026-12-23)

## Corpus Check
- 327 files · ~369,396 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .otf 5, (none) 4, .example 2)

## Summary
- 2069 nodes · 5566 edges · 121 communities (99 shown, 22 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 101 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e744ef51`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/_layout.tsx
- useTokens
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- merge.test.ts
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
- [id].tsx
- src/testing.ts
- 개인정보 처리방침
- mobile/package.json
- push-primer.tsx
- compare.tsx
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- recommend.ts
- data/behavior.ts
- pdf-schedule.ts
- .claude/CLAUDE.md
- supabase/README.md
- delete-account/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- score.ts
- reco/src/index.ts
- shared/src/index.ts
- rank.ts
- 프로젝트 규칙
- ok
- myhome-web.test.ts
- prod-secrets.mjs
- elyes-ocr.ts
- LICENSE-Pretendard.md
- sh.ts
- steps
- (home)/index.tsx
- notice.ts
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- run-soco.mjs
- Result
- pipeline.ts
- sh-ocr.ts
- applyhome-sale.ts
- 03-personalize-toggle.yaml
- expo-image@~58.0.19
- competition.ts
- notices.ts
- src/chance.ts
- card.ts
- 04-onboarding-answer.yaml
- amounts.ts
- src/calendar.ts
- juso.ts
- ref_node_fs
- config.yaml
- cluster.ts
- elyes-ocr.ts
- expo-device
- groups.ts
- expo-linking@~58.0.17
- react-native-screens@~4.31.0
- pdf-amounts.ts
- client.ts
- labels.ts
- pipeline.test.ts
- files.ts
- map.ts
- 데이터 소스 명세
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- MapCanvas
- gh.ts
- soco.ts
- pdf-areas.ts
- expo-font
- expo-notifications
- react-native-worklets@0.13.3
- run.mjs
- expo-symbols
- (notices)/index.tsx
- elyes-ocr/package.json
- collections.ts
- notice.test.ts
- react-native-gesture-handler@~3.3.0
- tags.ts
- pdf-supply.ts
- color.ts
- 벤치마크: public-home.com (공공주택알리미)
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- .maestro/README.md
- expo@~58.1.4
- expo-splash-screen
- expo-status-bar
- expo-web-browser
- @homecoming/reco@*
- react-dom@19.3.0
- react-native-maps

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 97 edges
2. `AppText()` - 90 edges
3. `ok()` - 75 edges
4. `cleanText()` - 64 edges
5. `err()` - 55 edges
6. `react-native` - 50 edges
7. `runIngest()` - 50 edges
8. `PressableScale()` - 45 edges
9. `Button()` - 41 edges
10. `Result` - 39 edges

## Surprising Connections (you probably didn't know these)
- `2. iOS 느낌을 내는 방법` --references--> `Icon()`  [INFERRED]
  DESIGN.md → apps/mobile/src/ui/icon.tsx
- `색 (라이트 / 다크)` --references--> `text()`  [INFERRED]
  DESIGN.md → packages/shared/src/card.ts
- `무엇을 대조하나` --references--> `applyhome()`  [INFERRED]
  docs/coverage-audit.md → scripts/coverage-audit.ts
- `롯데 엘리스 OCR (2026-12-21)` --references--> `elyesScheduleCells()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/elyes-ocr.ts
- `SH 공고문 OCR (2026-12-22)` --references--> `agreedRentRows()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/sh-ocr.ts

## Import Cycles
- None detected.

## Communities (121 total, 22 thin omitted)

### Community 0 - "app/_layout.tsx"
Cohesion: 0.18
Nodes (14): FONTS, Root(), RootLayout(), SHEET, useBackToExit(), HomeLayout(), MeLayout(), NoticesLayout() (+6 more)

### Community 1 - "useTokens"
Cohesion: 0.17
Nodes (38): CalendarScreen(), FileCard(), FileLink(), Match(), NoticeDetailScreen(), TopBar(), Onboarding(), Questions() (+30 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "merge.test.ts"
Cohesion: 0.11
Nodes (21): isRecord(), parseApplyhomeResponse(), items(), ps, urbty, contentHash(), stableStringify(), LhListItem (+13 more)

### Community 4 - "extract.ts"
Cohesion: 0.07
Nodes (49): 남은 일, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout, holdoutResults (+41 more)

### Community 5 - "elyes.ts"
Cohesion: 0.14
Nodes (24): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+16 more)

### Community 6 - "expo"
Cohesion: 0.06
Nodes (34): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, usesNonExemptEncryption (+26 more)

### Community 7 - "coverage-audit.ts"
Cohesion: 0.10
Nodes (31): applyhome(), args, auditApplyhome(), auditElyes(), auditGh(), auditSh(), auditSoco(), board() (+23 more)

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
Nodes (17): dependencies, expo-glass-effect@~58.0.6, expo-haptics@~58.0.8, expo-router@~58.1.1, expo-system-ui@~58.0.7, @expo/ui@~58.2.0, react@19.3.0, react-native@0.88.2 (+9 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.18
Nodes (11): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트, DESIGN.md: 디자인 원칙과 토큰 (+3 more)

### Community 13 - "cleanText"
Cohesion: 0.10
Nodes (39): 규칙, areaSigungu(), byLabel(), common(), DatedRound, fileKind(), isRecord(), LhBlocks (+31 more)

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
Cohesion: 0.07
Nodes (54): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, StepBody(), styles, toggle() (+46 more)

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
Cohesion: 0.07
Nodes (62): AlertCardProps, styles, ButtonProps, look, styles, ChipProps, styles, ChoiceProps (+54 more)

### Community 28 - "steps"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, NODE_NO_WARNINGS, OCR_LIMIT, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, limit (+24 more)

### Community 29 - "data/push.ts"
Cohesion: 0.12
Nodes (31): AlertsSheet(), close(), styles, Alerts(), useAlerts(), effectiveOffsets(), EMPTY, enableAlerts() (+23 more)

### Community 30 - "[id].tsx"
Cohesion: 0.13
Nodes (24): ActionBar(), areaLabel(), Chance(), CHANCE_STEPS, CHANCE_TONE, chanceBasis(), Detail(), figures() (+16 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.24
Nodes (12): byId, gangnam, nowon, p, eligibility(), events(), notice(), NOW (+4 more)

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): expo-build-properties@~58.0.12, expo-constants@~58.0.16, @homecoming/shared@*, @react-native-async-storage/async-storage@2.2.0, main, name, private, version (+4 more)

### Community 34 - "push-primer.tsx"
Cohesion: 0.12
Nodes (14): styles, close(), POINTS, styles, Tokens, colors, ColorScheme, dark (+6 more)

### Community 35 - "compare.tsx"
Cohesion: 0.12
Nodes (21): area(), bestIndex(), CompareScreen(), ELIGIBILITY_LABEL, Line, styles, Summary(), FILTERS (+13 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.14
Nodes (16): ACCENT, cover(), DOT, glyph(), here, HOUSE, lightBlock, mix() (+8 more)

### Community 38 - "recommend.ts"
Cohesion: 0.13
Nodes (25): CardTag, fetchChances(), fetchEligibility(), Fit, NONE, num(), toFit(), useFits() (+17 more)

### Community 39 - "data/behavior.ts"
Cohesion: 0.24
Nodes (10): BehaviorState, COLD_START_EVENTS, EventRow, fetchPreferences(), listeners, loadEnabled(), num(), setPersonalize() (+2 more)

### Community 40 - "pdf-schedule.ts"
Cohesion: 0.53
Nodes (3): isoOf(), pad(), winnerFromNoticeText()

### Community 43 - "delete-account/index.ts"
Cohesion: 0.24
Nodes (3): AccountDeps, AccountResult, runDeleteAccount()

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.22
Nodes (9): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 4~6. 광역 지방공사 (광주·전남·강원) — 2026-12-21 추가, 7. 한국토지주택공사 (LH) 매입임대 공급대상 주택목록 — 2026-12-22 추가, 공공데이터 제공신청서 초안 (7건), 공통 문구 (모든 건에 같이 사용), 제출 후 (+1 more)

### Community 47 - "score.ts"
Cohesion: 0.17
Nodes (21): matchRegion(), normalizeSido(), parseRegion(), Region, RegionMatch, SHORT, shortSido(), SIDO (+13 more)

### Community 48 - "reco/src/index.ts"
Cohesion: 0.20
Nodes (21): bracketLevel(), Config, count(), eok(), evaluateEligibility(), evaluateNotice(), evaluateRule(), kstYear() (+13 more)

### Community 49 - "shared/src/index.ts"
Cohesion: 0.20
Nodes (21): askDismiss(), TypeArt(), Like, LikeButton(), styles, MATCH_LABEL, MatchBadge(), NoticeCard() (+13 more)

### Community 50 - "rank.ts"
Cohesion: 0.11
Nodes (29): EligibilityListProps, 4. 마일스톤, band(), behaviorMultiplier(), behaviorReason(), Config, DIMS, FeatureSource (+21 more)

### Community 51 - "프로젝트 규칙"
Cohesion: 0.40
Nodes (5): graphify, 디자인 (최우선), 문서, 제품 핵심 원칙 (모든 작업의 기준), 프로젝트 규칙

### Community 52 - "ok"
Cohesion: 0.11
Nodes (31): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), locorpDetailedIds(), setEligibility(), shDetailedIds(), upsert() (+23 more)

### Community 53 - "myhome-web.test.ts"
Cohesion: 0.23
Nodes (7): parseMyhomeAmounts(), positive(), myhomeAmountCandidates(), rent, setMyhomeAmounts(), MyhomeAmountStore, runMyhomeAmounts()

### Community 54 - "prod-secrets.mjs"
Cohesion: 0.20
Nodes (6): check, dir, lines, missing, NAMES, ref

### Community 55 - "elyes-ocr.ts"
Cohesion: 0.10
Nodes (29): SH 공고문 OCR (2026-12-22), 공고 수집 파이프라인 (M2), 구조, 그림 표 OCR: 청년안심주택 (2026-12-22), 남은 일, 누락 점검, 단지 짝짓기 (LH ↔ 마이홈), 로컬 실행 (+21 more)

### Community 57 - "sh.ts"
Cohesion: 0.15
Nodes (23): bodySubscription(), fileKind(), span(), toRound(), fileOf(), fieldKind(), KINDS, looseSubscription() (+15 more)

### Community 58 - "steps"
Cohesion: 0.06
Nodes (33): runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group, default, description (+25 more)

### Community 59 - "(home)/index.tsx"
Cohesion: 0.17
Nodes (22): MapScreen(), headline(), Home(), openNotice(), Ranked, Section(), styles, who() (+14 more)

### Community 60 - "notice.ts"
Cohesion: 0.15
Nodes (15): Row, RoundRow, RoundKind, NoticePhase, NoticeSchedule, parse(), relative(), RoundLike (+7 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 63 - "run-soco.mjs"
Cohesion: 0.24
Nodes (9): sharp, tesseract(), prepareForOcr(), openPdf(), readRents(), getPdf(), halves(), ocrNotice() (+1 more)

### Community 64 - "Result"
Cohesion: 0.15
Nodes (4): ApiClient, IngestOptions, IngestStore, Result

### Community 65 - "pipeline.ts"
Cohesion: 0.08
Nodes (59): 광역 지방공사 임대 게시판 (2026-12-20), EligibilityPayload, EndpointName, cell(), parseGhDetail(), parseGhList(), scheduleRounds(), lhDetailParams() (+51 more)

### Community 66 - "sh-ocr.ts"
Cohesion: 0.26
Nodes (17): get(), main(), ocrNotice(), openPreview(), pageImage(), agreedRentRows(), between(), digits() (+9 more)

### Community 67 - "applyhome-sale.ts"
Cohesion: 0.12
Nodes (51): ApplyhomeItem, ApplyhomeOp, ApplyhomeRentModel, isApplyhomeRental(), normalizeApplyhome(), ApplyhomeModel, ApplyhomeSaleOp, category() (+43 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 70 - "competition.ts"
Cohesion: 0.11
Nodes (23): CANC_KINDS, CompetitionCandidate, competitionOp, CompetitionRow, CompetitionStats, CompetitionStore, CompetitionWrite, isRecord() (+15 more)

### Community 71 - "notices.ts"
Cohesion: 0.20
Nodes (13): toChanceRow(), fetchDetail(), FileRow, HouseTypeRow, NoticeCardRow, num(), PAGE_SIZE, PdfAmountRow (+5 more)

### Community 72 - "src/chance.ts"
Cohesion: 0.13
Nodes (19): NoticeDetail, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정, CHANCE_LABEL (+11 more)

### Community 73 - "card.ts"
Cohesion: 0.18
Nodes (13): 세 겹으로 채운다, ART_KINDS, ART_TONES, ArtKind, ArtTone, compactWon(), dayCell, noticeArt() (+5 more)

### Community 74 - "04-onboarding-answer.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 75 - "amounts.ts"
Cohesion: 0.07
Nodes (39): fillWebAmounts(), LH 매입임대 공급 지역 (2026-12-21), LH 위치 보완 (2026-12-21), 결과 (2026-12-20, 로컬 DB 749건), 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고), 금액·자격·SH OCR (2026-12-22), 금액 채움률 정정과 주택형별 금액 (2026-12-22), 당첨자 발표일: 공고문 PDF 읽기 (2026-12-22) (+31 more)

### Community 76 - "src/calendar.ts"
Cohesion: 0.15
Nodes (21): styles, TONES, WEEK, steps(), fetchMonth(), fetchTypes(), MonthState, useCalendarMonth() (+13 more)

### Community 77 - "juso.ts"
Cohesion: 0.12
Nodes (25): addressTarget, geocodeQuery(), withoutRenamedGu(), createJusoGeocoder(), call(), coordOf(), geocode(), search() (+17 more)

### Community 78 - "ref_node_fs"
Cohesion: 0.10
Nodes (12): fs, path, dest, here, left, lines, md, p (+4 more)

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 80 - "cluster.ts"
Cohesion: 0.23
Nodes (11): cellSize(), Cluster, CLUSTER_COLUMNS, clusterPoints(), homeCount(), KOREA_REGION, MapPoint, MapSpot (+3 more)

### Community 81 - "elyes-ocr.ts"
Cohesion: 0.18
Nodes (23): cellLines(), Columns, dayNum(), ElyesOcrResult, ElyesOcrUnit, elyesScheduleCells(), isMoney(), isoDate() (+15 more)

### Community 83 - "groups.ts"
Cohesion: 0.18
Nodes (8): groupsOf(), Grouped, groupNotice(), GroupUnit, Labeled, NoticeGroup, NoticeGroups, UnitOwned

### Community 86 - "pdf-amounts.ts"
Cohesion: 0.26
Nodes (17): amountTokens(), areaOfSum(), at(), DEPOSIT_RANGE, inRange(), multiplierOf(), NAME, nameOf() (+9 more)

### Community 87 - "client.ts"
Cohesion: 0.16
Nodes (14): JusoGeocoderOptions, ApiClientOptions, BYTE_HOSTS, createApiClient(), call(), getBytes(), once(), ENDPOINTS (+6 more)

### Community 88 - "labels.ts"
Cohesion: 0.24
Nodes (13): fetchCards(), toCard(), agencyShort(), areasLabel(), homeTypeFilter(), publicAgencyShort(), regionLabel(), ROUND_LABEL (+5 more)

### Community 89 - "pipeline.test.ts"
Cohesion: 0.11
Nodes (19): 공고문 PDF 금액표 (2026-12-21), runAmountPdf(), runGhPdf(), runWinnerPdf(), amountPdfCandidates(), Call, eligibilityStore(), emptyLh (+11 more)

### Community 90 - "files.ts"
Cohesion: 0.25
Nodes (8): Files(), EXTRA_FILE_GROUPS, FILE_GROUP_LABEL, fileGroup, fileLabel(), FileLike, splitFiles(), TYPE_NAME

### Community 91 - "map.ts"
Cohesion: 0.24
Nodes (13): withChances(), fetchMap(), MapData, place(), Raw, State, useMapData(), fetchPage() (+5 more)

### Community 92 - "데이터 소스 명세"
Cohesion: 0.09
Nodes (22): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+14 more)

### Community 93 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.29
Nodes (7): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 94 - "MapCanvas"
Cohesion: 0.12
Nodes (19): easeOut, styles, Bubble(), CountMarker(), MapCanvas, MapCanvasHandle, MapCanvasProps, MapMarker (+11 more)

### Community 95 - "gh.ts"
Cohesion: 0.12
Nodes (24): ghCategory(), GhDetail, ghDetailUrl(), ghKey(), GhListItem, normalizeGh(), pickGhForDetail(), Point (+16 more)

### Community 96 - "soco.ts"
Cohesion: 0.24
Nodes (16): bulletFields(), ENTITIES, guFromCode(), isoDate(), isRecord(), normalizeSoco(), pad(), parseSocoList() (+8 more)

### Community 97 - "pdf-areas.ts"
Cohesion: 0.21
Nodes (13): areasFromListCells(), areasFromNoticeText(), FULL_ADDRESS, inflateRaw(), LIST_CELL, ranked(), sameSido(), unzip() (+5 more)

### Community 101 - "run.mjs"
Cohesion: 0.30
Nodes (11): GAP_MS, rpc(), run(), sleep(), UA, allowed(), getImage(), getText() (+3 more)

### Community 103 - "(notices)/index.tsx"
Cohesion: 0.12
Nodes (14): CATEGORY, DEPOSITS, NO_FILTER, REGIONS, RENTS, SORT, STATUS, styles (+6 more)

### Community 104 - "elyes-ocr/package.json"
Cohesion: 0.19
Nodes (12): @napi-rs/canvas, pdfjs-dist, dependencies, @napi-rs/canvas@^1.2.1, pdfjs-dist@^6.5.438, sharp@0.34.5, unpdf@^3.1.0, description (+4 more)

### Community 105 - "collections.ts"
Cohesion: 0.18
Nodes (16): logEvent(), clearDismissed(), clearRecent(), Collections, COMPARE_MAX, deleteDismissEvents(), dismissNotice(), listeners (+8 more)

### Community 106 - "notice.test.ts"
Cohesion: 0.39
Nodes (6): when(), formatKstDateTime(), formatWon(), splitWon(), splitWonRange(), NOW

### Community 108 - "tags.ts"
Cohesion: 0.21
Nodes (9): BEHAVIOR_REASONS, GROUP_LABEL, activityTags(), MATCH_REASONS, ReasonTag, reasonTags(), STRONG_MATCH_SCORE, EligibilityResult (+1 more)

### Community 109 - "pdf-supply.ts"
Cohesion: 0.47
Nodes (7): fromStatusTable(), fromSupplyTable(), num(), readTable(), sane(), SENTENCE, supplyFromNoticeText()

### Community 110 - "color.ts"
Cohesion: 0.70
Nodes (4): channel(), contrastRatio(), parseHex(), relativeLuminance()

### Community 111 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.29
Nodes (7): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미), unit()

### Community 112 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 669 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `체크리스트` connect `useTokens` to `pipeline.ts`, `compare.tsx`, `map.ts`, `tags.ts`, `juso.ts`, `shared/src/index.ts`, `rank.ts`, `(home)/index.tsx`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`?**
  _High betweenness centrality (0.297) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Why does `runLocorpPdf()` connect `pipeline.ts` to `useTokens`, `applyhome-sale.ts`, `extract.ts`, `ok`, `pipeline.test.ts`?**
  _High betweenness centrality (0.237) - this node is a cross-community bridge._
- **Should `merge.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11384615384615385 - nodes in this community are weakly interconnected._
- **Why does `AppText()` connect `useTokens` to `push-primer.tsx`, `compare.tsx`, `(notices)/index.tsx`, `shared/src/index.ts`, `src/calendar.ts`, `shared/src/index.ts`, `(me)/index.tsx`, `[id].tsx`, `files.ts`, `(home)/index.tsx`, `data/push.ts`, `MapCanvas`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
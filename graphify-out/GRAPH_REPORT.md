# Graph Report - homeComing  (2026-12-24)

## Corpus Check
- 358 files · ~398,953 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .otf 5, .tsv 5, (none) 4)

## Summary
- 2289 nodes · 6104 edges · 124 communities (102 shown, 22 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 126 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3b534f62`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lh-demand.ts
- useTokens
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- (home)/index.tsx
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
- pipeline.ts
- src/testing.ts
- 개인정보 처리방침
- mobile/package.json
- gh.ts
- data/behavior.ts
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- recommend.ts
- reco/src/index.ts
- cluster.ts
- .claude/CLAUDE.md
- supabase/README.md
- delete-account/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- rank.ts
- reco/src/index.ts
- design.tsx
- rank.ts
- 프로젝트 규칙
- ok
- lh-score.ts
- ref_node_fs
- merge.ts
- LICENSE-Pretendard.md
- sh.ts
- steps
- merge.test.ts
- [id].tsx
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- RecoNotice
- Result
- locorp.ts
- sh-ocr.ts
- applyhome-sale.ts
- 03-personalize-toggle.yaml
- notices.ts
- competition.ts
- collections.ts
- 수집 누락 점검 — 최근 14일 (2026-12-10 ~ 2026-12-24)
- 지난 회차 경쟁률과 당첨 확률 (기획)
- 04-onboarding-answer.yaml
- amounts.ts
- data/calendar.ts
- juso.ts
- odds-section.tsx
- config.yaml
- data-audit.ts
- elyes-ocr.ts
- expo-device
- groups.ts
- expo-linking@~58.0.17
- .maestro/README.md
- pdf-amounts.ts
- client.ts
- labels.ts
- reco-audit.ts
- myhome-web.test.ts
- src/types.ts
- notice.ts
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- MapCanvas
- pdf-supply.ts
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- pdf-areas.ts
- expo-font
- expo-notifications
- expo-build-properties@~58.0.12
- run-sh.mjs
- expo-glass-effect@~58.0.6
- compare.ts
- elyes-ocr/package.json
- expo-image
- 데이터 소스 명세
- react-native-gesture-handler@~3.3.0
- odds.ts
- react-native-screens@~4.31.0
- color.ts
- react-native-worklets@0.13.3
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- files.ts
- expo-splash-screen
- @homecoming/reco@*
- export-privacy.mjs
- expo-constants
- probe-apis.mjs
- db.ts
- run-soco.mjs
- react-native-web@~0.21.4
- @supabase/supabase-js

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 104 edges
2. `AppText()` - 97 edges
3. `ok()` - 82 edges
4. `cleanText()` - 68 edges
5. `err()` - 61 edges
6. `react-native` - 51 edges
7. `runIngest()` - 50 edges
8. `PressableScale()` - 48 edges
9. `Result` - 46 edges
10. `Button()` - 45 edges

## Surprising Connections (you probably didn't know these)
- `2. iOS 느낌을 내는 방법` --references--> `Icon()`  [INFERRED]
  DESIGN.md → apps/mobile/src/ui/icon.tsx
- `남은 일` --references--> `evaluateNotice()`  [INFERRED]
  docs/eligibility.md → packages/reco/src/eligibility.ts
- `색 (라이트 / 다크)` --references--> `text()`  [INFERRED]
  DESIGN.md → packages/shared/src/card.ts
- `세 겹으로 채운다` --references--> `text()`  [INFERRED]
  docs/eligibility.md → packages/shared/src/card.ts
- `2-2. 분양임대공고별 상세정보 조회` --references--> `serviceKey()`  [INFERRED]
  docs/data-sources.md → scripts/coverage-audit.ts

## Import Cycles
- None detected.

## Communities (124 total, 22 thin omitted)

### Community 0 - "lh-demand.ts"
Cohesion: 0.16
Nodes (15): LH·SH 접수 결과 → 지난 회차 경쟁률 (2026-12-24), cells(), complexName(), demandSigungu(), HEAD, LhDemandCandidate, LhDemandRow, LhDemandStore (+7 more)

### Community 1 - "useTokens"
Cohesion: 0.08
Nodes (72): CalendarScreen(), styles, TONES, WEEK, area(), bestIndex(), CompareScreen(), ELIGIBILITY_LABEL (+64 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "(home)/index.tsx"
Cohesion: 0.13
Nodes (31): ActionBar(), askDismiss(), ART, HomeArt(), HomeArtProps, styles, TypeArt(), Like (+23 more)

### Community 4 - "extract.ts"
Cohesion: 0.07
Nodes (47): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout (+39 more)

### Community 5 - "elyes.ts"
Cohesion: 0.15
Nodes (23): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+15 more)

### Community 6 - "expo"
Cohesion: 0.06
Nodes (34): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, usesNonExemptEncryption (+26 more)

### Community 7 - "coverage-audit.ts"
Cohesion: 0.09
Nodes (38): GET `/rsdtRcritNtcList`: 공공임대주택 모집공고, 구조, api(), applyhome(), args, auditApplyhome(), auditElyes(), auditGh() (+30 more)

### Community 8 - "package.json"
Cohesion: 0.10
Nodes (24): devDependencies, jest@^29.7.0, ts-jest@^29.2.5, @types/jest@^29.5.14, typescript@~6.0.3, unpdf@^3.1.0, typescript, unpdf (+16 more)

### Community 9 - "send.ts"
Cohesion: 0.11
Nodes (20): ANDROID_CHANNEL, buildMessages(), chunks(), clip(), deadToken(), DuePush, ExpoClient, ExpoMessage (+12 more)

### Community 10 - "reset-project.js"
Cohesion: 0.15
Nodes (8): exampleAssets, exampleDirPath, fs, oldDirs, path, readline, rl, root

### Community 11 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, expo@~58.1.4, expo-haptics@~58.0.8, expo-router@~58.1.1, expo-status-bar@~58.0.6, expo-symbols@~58.0.5, expo-web-browser@~58.1.0, @homecoming/shared@* (+9 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.18
Nodes (11): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트, DESIGN.md: 디자인 원칙과 토큰 (+3 more)

### Community 13 - "cleanText"
Cohesion: 0.11
Nodes (37): areaSigungu(), byLabel(), common(), fileKind(), isRecord(), lhCategory(), lhCorrections(), lhDetailParams() (+29 more)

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
Cohesion: 0.09
Nodes (46): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, Questions(), StepBody(), styles (+38 more)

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
Cohesion: 0.05
Nodes (77): styles, close(), POINTS, styles, requestPermission(), AlertCardProps, styles, ButtonProps (+69 more)

### Community 28 - "steps"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, NODE_NO_WARNINGS, OCR_LIMIT, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, limit (+24 more)

### Community 29 - "data/push.ts"
Cohesion: 0.07
Nodes (45): AlertsSheet(), close(), styles, FONTS, Root(), RootLayout(), SHEET, useBackToExit() (+37 more)

### Community 30 - "pipeline.ts"
Cohesion: 0.07
Nodes (44): EligibilityPayload, ApplyhomeSaleOp, LhBlocks, lhRankText(), parseMyhomeAmounts(), positive(), WebAmountRow, PdfAmountRow (+36 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.28
Nodes (10): p, eligibility(), events(), notice(), NOW, profile(), youth, youthRule (+2 more)

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): expo-system-ui@~58.0.7, @expo/ui@~58.2.0, react-dom@19.3.0, react-native-maps@1.29.11, main, name, private, version (+4 more)

### Community 34 - "gh.ts"
Cohesion: 0.09
Nodes (31): cell(), GH_BASE, GH_BOARDS, GhBoard, GhDetail, ghDetailUrl(), ghKey(), GhListItem (+23 more)

### Community 35 - "data/behavior.ts"
Cohesion: 0.11
Nodes (27): Personalize(), BehaviorState, COLD_START_EVENTS, EventRow, fetchPreferences(), listeners, loadEnabled(), num() (+19 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.14
Nodes (16): ACCENT, cover(), DOT, glyph(), here, HOUSE, lightBlock, mix() (+8 more)

### Community 38 - "recommend.ts"
Cohesion: 0.15
Nodes (19): CardTag, fetchChances(), fetchPastRows(), toChanceRow(), fetchEligibility(), Fit, NONE, num() (+11 more)

### Community 39 - "reco/src/index.ts"
Cohesion: 0.13
Nodes (20): toFit(), BEHAVIOR_REASONS, specialTarget(), MEDIAN_INCOME, URBAN_WORKER_INCOME, CutoffLine, Odds, OddsGroup (+12 more)

### Community 40 - "cluster.ts"
Cohesion: 0.14
Nodes (21): withChances(), fetchMap(), MapData, place(), Raw, State, useMapData(), fetchPage() (+13 more)

### Community 43 - "delete-account/index.ts"
Cohesion: 0.24
Nodes (3): AccountDeps, AccountResult, runDeleteAccount()

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.22
Nodes (9): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 4~6. 광역 지방공사 (광주·전남·강원) — 2026-12-21 추가, 7. 한국토지주택공사 (LH) 매입임대 공급대상 주택목록 — 2026-12-22 추가, 공공데이터 제공신청서 초안 (7건), 공통 문구 (모든 건에 같이 사용), 제출 후 (+1 more)

### Community 47 - "rank.ts"
Cohesion: 0.30
Nodes (10): matchRegion(), normalizeSido(), parseRegion(), Region, RegionMatch, SHORT, shortSido(), SIDO (+2 more)

### Community 48 - "reco/src/index.ts"
Cohesion: 0.22
Nodes (16): bracketLevel(), Config, count(), eok(), evaluateEligibility(), evaluateRule(), kstYear(), possibleAges() (+8 more)

### Community 49 - "design.tsx"
Cohesion: 0.27
Nodes (10): FILTERS, inDays(), PreviewScreen(), sampleNotices(), Section(), styles, SWATCHES, TYPE_SAMPLES (+2 more)

### Community 50 - "rank.ts"
Cohesion: 0.16
Nodes (22): 4. 마일스톤, behaviorMultiplier(), behaviorReason(), evaluateNotice(), withUnknownIncome(), eligibilityLines(), FIELD_LABEL, rankNotices() (+14 more)

### Community 51 - "프로젝트 규칙"
Cohesion: 0.40
Nodes (5): graphify, 디자인 (최우선), 문서, 제품 핵심 원칙 (모든 작업의 기준), 프로젝트 규칙

### Community 52 - "ok"
Cohesion: 0.09
Nodes (40): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), linkLocorp(), locorpDetailedIds(), setEligibility(), shDetailedIds() (+32 more)

### Community 53 - "lh-score.ts"
Cohesion: 0.15
Nodes (18): 규칙, CompetitionStats, LhScoreRow, LhScoreStore, parseCutoff(), parseLhScores(), Raw, runLhScores() (+10 more)

### Community 54 - "ref_node_fs"
Cohesion: 0.09
Nodes (11): fs, path, day, check, dir, lines, missing, NAMES (+3 more)

### Community 55 - "merge.ts"
Cohesion: 0.29
Nodes (14): baseTitle(), complexCore(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections() (+6 more)

### Community 57 - "sh.ts"
Cohesion: 0.09
Nodes (46): bodySubscription(), fileKind(), ghCategory(), parseGhDetail(), scheduleRounds(), span(), toRound(), fileOf() (+38 more)

### Community 58 - "steps"
Cohesion: 0.06
Nodes (33): runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group, default, description (+25 more)

### Community 59 - "merge.test.ts"
Cohesion: 0.16
Nodes (15): contentHash(), stableStringify(), lhItem, lhItems, myhome, myNotice, overlapPan, rentItems (+7 more)

### Community 60 - "[id].tsx"
Cohesion: 0.07
Nodes (48): areaLabel(), Chance(), Detail(), figures(), Group, groupsOf(), NoticeDetailScreen(), overallOf() (+40 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 63 - "RecoNotice"
Cohesion: 0.13
Nodes (18): ListItem, RecoItem, 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트 (+10 more)

### Community 64 - "Result"
Cohesion: 0.14
Nodes (4): ApiClient, IngestOptions, IngestStore, Result

### Community 65 - "locorp.ts"
Cohesion: 0.16
Nodes (27): auditLocorp(), load(), EndpointName, dayNum(), isLocorpRecruit(), isRecord(), LocorpBoard, LocorpDetail (+19 more)

### Community 66 - "sh-ocr.ts"
Cohesion: 0.32
Nodes (13): ocrNotice(), agreedRentRows(), between(), digits(), isLocationPage(), jeonseOf(), rentRows(), shOcrAmounts() (+5 more)

### Community 67 - "applyhome-sale.ts"
Cohesion: 0.11
Nodes (54): ApplyhomeItem, ApplyhomeOp, ApplyhomeRentModel, isApplyhomeRental(), isRecord(), normalizeApplyhome(), parseApplyhomeResponse(), ApplyhomeModel (+46 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 69 - "notices.ts"
Cohesion: 0.11
Nodes (22): CategoryFilter, fetchDetail(), FileRow, HouseTypeRow, NoticeDetail, num(), PAGE_SIZE, PdfAmountRow (+14 more)

### Community 70 - "competition.ts"
Cohesion: 0.14
Nodes (19): CANC_KINDS, CompetitionCandidate, competitionOp, CompetitionRow, CompetitionStore, CompetitionWrite, isRecord(), num() (+11 more)

### Community 71 - "collections.ts"
Cohesion: 0.10
Nodes (22): clearCompare(), clearDismissed(), clearRecent(), Collections, deleteDismissEvents(), fetchCards(), listeners, load() (+14 more)

### Community 72 - "수집 누락 점검 — 최근 14일 (2026-12-10 ~ 2026-12-24)"
Cohesion: 0.07
Nodes (29): GH 매입임대 (sr7155): 원본 0건 / DB 0건 (100%), GH 임대주택 (sr7150): 원본 4건 / DB 4건 (100%), LH 청약플러스 (공식 API): 원본 52건 / DB 49건 (94%), SH 모집공고 (m_247): 원본 4건 / DB 4건 (100%), 값이 이상함 1건, 경남개발공사: 원본 0건 / DB 0건 (100%), 경상북도개발공사: 원본 0건 / DB 0건 (100%), 대구도시개발공사: 원본 0건 / DB 0건 (100%) (+21 more)

### Community 73 - "지난 회차 경쟁률과 당첨 확률 (기획)"
Cohesion: 0.29
Nodes (7): 계산 (`packages/reco/src/odds.ts`), 기준 자료 (위에서부터 우선), 다음, 답해야 하는 질문, 정직하게 밝히는 것, 지난 회차 경쟁률과 당첨 확률 (기획), 확률을 높이는 방법

### Community 74 - "04-onboarding-answer.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 75 - "amounts.ts"
Cohesion: 0.07
Nodes (41): fillWebAmounts(), LH 매입임대 공급 지역 (2026-12-21), LH 위치 보완 (2026-12-21), 결과 (2026-12-20, 로컬 DB 749건), 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고), 금액·자격·SH OCR (2026-12-22), 금액 채움률 정정과 주택형별 금액 (2026-12-22), 당첨자 발표일: 공고문 PDF 읽기 (2026-12-22) (+33 more)

### Community 76 - "data/calendar.ts"
Cohesion: 0.19
Nodes (16): fetchMonth(), MonthState, useCalendarMonth(), NoticeCardRow, NoticeQuery, CalendarEvent, calendarEvents(), CalendarNotice (+8 more)

### Community 77 - "juso.ts"
Cohesion: 0.11
Nodes (26): addressTarget, geocodeQuery(), withoutRenamedGu(), createJusoGeocoder(), call(), coordOf(), geocode(), search() (+18 more)

### Community 78 - "odds-section.tsx"
Cohesion: 0.30
Nodes (14): AGENCY, basisText(), Breakdown(), count(), Cutoffs(), METHOD_NOTE, MoreRow(), names() (+6 more)

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 80 - "data-audit.ts"
Cohesion: 0.10
Nodes (23): applyhomeItems(), args, bad, Card, cards, check(), db, dup (+15 more)

### Community 81 - "elyes-ocr.ts"
Cohesion: 0.09
Nodes (37): SH 공고문 OCR (2026-12-22), 공고 수집 파이프라인 (M2), 공고문 PDF 금액표 (2026-12-21), 광역 지방공사 임대 게시판 (2026-12-20), 그림 표 OCR: 청년안심주택 (2026-12-22), 남은 일, 누락 점검, 로컬 실행 (+29 more)

### Community 83 - "groups.ts"
Cohesion: 0.12
Nodes (13): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미), Grouped, GroupUnit (+5 more)

### Community 86 - "pdf-amounts.ts"
Cohesion: 0.26
Nodes (17): amountTokens(), areaOfSum(), at(), DEPOSIT_RANGE, inRange(), multiplierOf(), NAME, nameOf() (+9 more)

### Community 87 - "client.ts"
Cohesion: 0.16
Nodes (15): ApiClientOptions, BYTE_HOSTS, createApiClient(), call(), getBytes(), once(), takeSlot(), ENDPOINTS (+7 more)

### Community 88 - "labels.ts"
Cohesion: 0.20
Nodes (17): steps(), toCard(), agencyShort(), areasLabel(), homeTypeFilter(), homeTypesOf(), mergeRounds(), publicAgencyShort() (+9 more)

### Community 89 - "reco-audit.ts"
Cohesion: 0.16
Nodes (12): titleConflicts(), Card, cards, conflicts, db, lines, noRules, notices (+4 more)

### Community 90 - "myhome-web.test.ts"
Cohesion: 0.22
Nodes (6): getText(), myhomeAmountCandidates(), rent, setMyhomeAmounts(), MyhomeAmountStore, runMyhomeAmounts()

### Community 91 - "src/types.ts"
Cohesion: 0.25
Nodes (8): EligibilityListProps, EligibilityReason, EligibilityStatus, FeatureDim, MaritalStatus, ReasonField, ReasonLevel, TargetGroup

### Community 92 - "notice.ts"
Cohesion: 0.13
Nodes (21): PdfAmounts(), started(), styles, Timeline(), when(), formatKstDateTime(), formatWon(), splitWon() (+13 more)

### Community 93 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.29
Nodes (7): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 94 - "MapCanvas"
Cohesion: 0.19
Nodes (12): Bubble(), CountMarker(), MapCanvas, MapCanvasHandle, MapCanvasProps, MapMarker, styles, MapCanvas (+4 more)

### Community 95 - "pdf-supply.ts"
Cohesion: 0.47
Nodes (7): fromStatusTable(), fromSupplyTable(), num(), readTable(), sane(), SENTENCE, supplyFromNoticeText()

### Community 96 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 97 - "pdf-areas.ts"
Cohesion: 0.21
Nodes (13): areasFromListCells(), areasFromNoticeText(), FULL_ADDRESS, inflateRaw(), LIST_CELL, ranked(), sameSido(), unzip() (+5 more)

### Community 101 - "run-sh.mjs"
Cohesion: 0.24
Nodes (16): GAP_MS, rpc(), run(), sleep(), UA, prepareForOcr(), allowed(), getImage() (+8 more)

### Community 103 - "compare.ts"
Cohesion: 0.27
Nodes (13): amounts, checkMyhomeAmounts(), attributeText(), compareDates(), compareNumbers(), datesIn(), hasNumber(), kstDay() (+5 more)

### Community 104 - "elyes-ocr/package.json"
Cohesion: 0.19
Nodes (12): @napi-rs/canvas, pdfjs-dist, dependencies, @napi-rs/canvas@^1.2.1, pdfjs-dist@^6.5.438, sharp@0.34.5, unpdf@^3.1.0, description (+4 more)

### Community 106 - "데이터 소스 명세"
Cohesion: 0.14
Nodes (14): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+6 more)

### Community 108 - "odds.ts"
Cohesion: 0.13
Nodes (24): 단지 짝짓기 (LH ↔ 마이홈), 청약홈 경쟁률 (2026-12-21), ChanceResult, chanceTag(), estimateChance(), rateOf(), now, userKinds() (+16 more)

### Community 110 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 112 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 114 - "files.ts"
Cohesion: 0.29
Nodes (7): EXTRA_FILE_GROUPS, FILE_GROUP_LABEL, fileGroup, fileLabel(), FileLike, splitFiles(), TYPE_NAME

### Community 120 - "export-privacy.mjs"
Cohesion: 0.22
Nodes (7): dest, here, left, lines, md, p, src

### Community 122 - "probe-apis.mjs"
Cohesion: 0.25
Nodes (4): name(), now, probes, results

### Community 124 - "db.ts"
Cohesion: 0.31
Nodes (8): dbNotices(), byIds(), chunk(), Conn, connect(), headers(), rows(), rpc()

### Community 125 - "run-soco.mjs"
Cohesion: 0.26
Nodes (8): sharp, tesseract(), openPdf(), readRents(), getPdf(), halves(), ocrNotice(), hasRentTable()

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 756 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `체크리스트` connect `useTokens` to `(home)/index.tsx`, `data/behavior.ts`, `reco/src/index.ts`, `cluster.ts`, `juso.ts`, `design.tsx`, `rank.ts`, `notice.ts`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`, `pipeline.ts`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `useTokens` be split into smaller, more focused modules?**
  _Cohesion score 0.08024691358024691 - nodes in this community are weakly interconnected._
- **Why does `runLocorpPdf()` connect `pipeline.ts` to `locorp.ts`, `useTokens`, `applyhome-sale.ts`, `extract.ts`, `elyes-ocr.ts`, `ok`?**
  _High betweenness centrality (0.150) - this node is a cross-community bridge._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Why does `AppText()` connect `useTokens` to `(home)/index.tsx`, `data/behavior.ts`, `odds-section.tsx`, `notice.ts`, `design.tsx`, `(me)/index.tsx`, `shared/src/index.ts`, `[id].tsx`, `data/push.ts`, `MapCanvas`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
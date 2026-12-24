# Graph Report - homeComing  (2026-12-24)

## Corpus Check
- 352 files · ~391,342 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .otf 5, (none) 4, .tsv 3)

## Summary
- 2283 nodes · 6086 edges · 130 communities (106 shown, 24 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 126 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `20f93ac8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lh-demand.ts
- useTokens
- Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱
- notice-row.tsx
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
- soco.ts
- design.tsx
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- recommend.ts
- data/behavior.ts
- cluster.ts
- .claude/CLAUDE.md
- supabase/README.md
- delete-account/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- region.ts
- reco/src/index.ts
- home-art.tsx
- rank.ts
- 프로젝트 규칙
- ok
- lh-score.ts
- ref_node_fs
- merge.ts
- LICENSE-Pretendard.md
- sh.ts
- steps
- [id].tsx
- notice.ts
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- reco-audit.ts
- Result
- locorp.ts
- sh-ocr.ts
- applyhome-sale.ts
- 03-personalize-toggle.yaml
- notices.ts
- competition.ts
- (notices)/index.tsx
- 수집 누락 점검 — 최근 14일 (2026-12-10 ~ 2026-12-24)
- 지난 회차 경쟁률과 당첨 확률 (기획)
- 04-onboarding-answer.yaml
- amounts.ts
- data/calendar.ts
- juso.ts
- export-privacy.mjs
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
- 공고 수집 파이프라인 (M2)
- compare.ts
- map.ts
- 수집 누락 점검
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- MapCanvas
- 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고)
- check
- pdf-areas.ts
- expo-font
- expo-notifications
- 추천 패키지 (M4)
- run-sh.mjs
- expo-symbols
- expo-router
- elyes-ocr/package.json
- probe-apis.mjs
- 데이터 소스 명세
- app/_layout.tsx
- reco/src/index.ts
- data/profile.ts
- color.ts
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 자격 조건 추출 (M3)
- db.ts
- expo-splash-screen
- expo-web-browser
- @homecoming/reco@*
- myhome-web.test.ts
- react-native-maps
- expo-constants
- pdf-schedule.ts
- expo-system-ui@~58.0.7
- @expo/ui@~58.2.0
- @homecoming/shared@*
- @react-native-async-storage/async-storage
- react-native-web@~0.21.4
- @supabase/supabase-js

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 103 edges
2. `AppText()` - 96 edges
3. `ok()` - 81 edges
4. `cleanText()` - 68 edges
5. `err()` - 60 edges
6. `react-native` - 51 edges
7. `runIngest()` - 50 edges
8. `PressableScale()` - 48 edges
9. `Button()` - 45 edges
10. `Result` - 45 edges

## Surprising Connections (you probably didn't know these)
- `2. iOS 느낌을 내는 방법` --references--> `Icon()`  [INFERRED]
  DESIGN.md → apps/mobile/src/ui/icon.tsx
- `남은 일` --references--> `evaluateNotice()`  [INFERRED]
  docs/eligibility.md → packages/reco/src/eligibility.ts
- `남은 일` --references--> `RecoNotice`  [INFERRED]
  docs/reco.md → packages/reco/src/types.ts
- `2-2. 분양임대공고별 상세정보 조회` --references--> `serviceKey()`  [INFERRED]
  docs/data-sources.md → scripts/coverage-audit.ts
- `GET `/rsdtRcritNtcList`: 공공임대주택 모집공고` --references--> `serviceKey()`  [INFERRED]
  docs/data-sources.md → scripts/coverage-audit.ts

## Import Cycles
- None detected.

## Communities (130 total, 24 thin omitted)

### Community 0 - "lh-demand.ts"
Cohesion: 0.13
Nodes (18): LH·SH 접수 결과 → 지난 회차 경쟁률 (2026-12-24), cells(), complexName(), demandSigungu(), HEAD, LhDemandCandidate, LhDemandRow, LhDemandStore (+10 more)

### Community 1 - "useTokens"
Cohesion: 0.09
Nodes (71): CalendarScreen(), styles, TONES, WEEK, CompareScreen(), easeOut, MapScreen(), styles (+63 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "notice-row.tsx"
Cohesion: 0.16
Nodes (28): ActionBar(), askDismiss(), HomeArt(), TypeArt(), Like, LikeButton(), styles, MATCH_LABEL (+20 more)

### Community 4 - "extract.ts"
Cohesion: 0.08
Nodes (40): holdout, holdoutResults, Label, labels, load(), noticeView(), results, score() (+32 more)

### Community 5 - "elyes.ts"
Cohesion: 0.15
Nodes (23): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+15 more)

### Community 6 - "expo"
Cohesion: 0.06
Nodes (34): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, usesNonExemptEncryption (+26 more)

### Community 7 - "coverage-audit.ts"
Cohesion: 0.09
Nodes (39): api(), applyhome(), args, auditApplyhome(), auditElyes(), auditGh(), auditLh(), auditLocorp() (+31 more)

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
Nodes (16): dependencies, expo@~58.1.4, expo-glass-effect@~58.0.6, expo-haptics@~58.0.8, expo-router@~58.1.1, expo-status-bar@~58.0.6, react@19.3.0, react-native@0.88.2 (+8 more)

### Community 12 - "DESIGN.md: 디자인 원칙과 토큰"
Cohesion: 0.20
Nodes (10): 0. 한 줄 방향, 1. 절대 금지: 공공기관 느낌, 2. iOS 느낌을 내는 방법, 3. 토큰, 5. 모션 (emil 원칙의 RN 적용), 6. 문구 톤, 7. 작업 게이트, DESIGN.md: 디자인 원칙과 토큰 (+2 more)

### Community 13 - "cleanText"
Cohesion: 0.08
Nodes (52): 규칙, areaSigungu(), byLabel(), common(), DatedRound, fileKind(), isRecord(), LhBlocks (+44 more)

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
Cohesion: 0.12
Nodes (34): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, StepBody(), styles, toggle() (+26 more)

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
Nodes (66): styles, AlertCardProps, styles, ButtonProps, look, styles, ChipProps, styles (+58 more)

### Community 28 - "steps"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, NODE_NO_WARNINGS, OCR_LIMIT, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, limit (+24 more)

### Community 29 - "data/push.ts"
Cohesion: 0.12
Nodes (30): AlertsSheet(), close(), styles, useAlerts(), effectiveOffsets(), EMPTY, enableAlerts(), getPermission() (+22 more)

### Community 30 - "pipeline.ts"
Cohesion: 0.08
Nodes (41): EligibilityPayload, ApplyhomeSaleOp, contentHash(), stableStringify(), WebAmountRow, PdfAmountRow, AmountPdfCandidate, AreaFileCandidate (+33 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.26
Nodes (11): byId, gangnam, nowon, p, eligibility(), events(), notice(), NOW (+3 more)

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): expo-build-properties@~58.0.12, expo-image@~58.0.19, react-dom@19.3.0, react-native-gesture-handler@~3.3.0, main, name, private, version (+4 more)

### Community 34 - "soco.ts"
Cohesion: 0.20
Nodes (18): 광역 지방공사 임대 게시판 (2026-12-20), bulletFields(), ENTITIES, guFromCode(), isoDate(), isRecord(), normalizeSoco(), pad() (+10 more)

### Community 35 - "design.tsx"
Cohesion: 0.23
Nodes (11): FILTERS, inDays(), PreviewScreen(), sampleNotices(), Section(), styles, SWATCHES, TYPE_SAMPLES (+3 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.14
Nodes (16): ACCENT, cover(), DOT, glyph(), here, HOUSE, lightBlock, mix() (+8 more)

### Community 38 - "recommend.ts"
Cohesion: 0.19
Nodes (17): fetchEligibility(), Fit, NONE, num(), toFit(), useFits(), ListItem, toRecoProfile() (+9 more)

### Community 39 - "data/behavior.ts"
Cohesion: 0.11
Nodes (26): BehaviorState, COLD_START_EVENTS, EventRow, fetchPreferences(), listeners, loadEnabled(), num(), setPersonalize() (+18 more)

### Community 40 - "cluster.ts"
Cohesion: 0.23
Nodes (11): cellSize(), Cluster, CLUSTER_COLUMNS, clusterPoints(), homeCount(), KOREA_REGION, MapPoint, MapSpot (+3 more)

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
Cohesion: 0.19
Nodes (17): GROUP_LABEL, matchRegion(), normalizeSido(), parseRegion(), Region, RegionMatch, SHORT, shortSido() (+9 more)

### Community 48 - "reco/src/index.ts"
Cohesion: 0.16
Nodes (22): bracketLevel(), Config, count(), eok(), evaluateEligibility(), evaluateNotice(), evaluateRule(), kstYear() (+14 more)

### Community 49 - "home-art.tsx"
Cohesion: 0.14
Nodes (20): ART, HomeArtProps, styles, PeriodStrip(), styles, ART_KINDS, ART_TONES, ArtKind (+12 more)

### Community 50 - "rank.ts"
Cohesion: 0.13
Nodes (27): EligibilityListProps, FIELD_LABEL, RankOptions, STATUS_LINE, STATUS_ORDER, recoConfig, areaFit(), budgetFit() (+19 more)

### Community 51 - "프로젝트 규칙"
Cohesion: 0.40
Nodes (5): graphify, 디자인 (최우선), 문서, 제품 핵심 원칙 (모든 작업의 기준), 프로젝트 규칙

### Community 52 - "ok"
Cohesion: 0.09
Nodes (40): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), locorpDetailedIds(), setEligibility(), shDetailedIds(), upsert() (+32 more)

### Community 53 - "lh-score.ts"
Cohesion: 0.20
Nodes (13): LhScoreRow, LhScoreStore, parseCutoff(), parseLhScores(), Raw, runLhScores(), scoreArea(), str() (+5 more)

### Community 54 - "ref_node_fs"
Cohesion: 0.09
Nodes (11): fs, path, day, check, dir, lines, missing, NAMES (+3 more)

### Community 55 - "merge.ts"
Cohesion: 0.24
Nodes (16): baseTitle(), complexCore(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections() (+8 more)

### Community 57 - "sh.ts"
Cohesion: 0.08
Nodes (52): bodySubscription(), cell(), fileKind(), ghCategory(), GhDetail, ghDetailUrl(), ghKey(), GhListItem (+44 more)

### Community 58 - "steps"
Cohesion: 0.06
Nodes (33): runs-on, steps, timeout-minutes, concurrency, cancel-in-progress, group, default, description (+25 more)

### Community 59 - "[id].tsx"
Cohesion: 0.06
Nodes (48): area(), bestIndex(), ELIGIBILITY_LABEL, Line, styles, Alerts(), areaLabel(), Chance() (+40 more)

### Community 60 - "notice.ts"
Cohesion: 0.14
Nodes (17): when(), formatKstDateTime(), formatWon(), splitWon(), splitWonRange(), NoticePhase, NoticeSchedule, parse() (+9 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 63 - "reco-audit.ts"
Cohesion: 0.12
Nodes (22): NoticeDetail, NoticeEligibility, RankedNotice, RecoProfile, checkRanked(), Persona, PERSONAS, ranked() (+14 more)

### Community 64 - "Result"
Cohesion: 0.15
Nodes (4): ApiClient, IngestOptions, IngestStore, Result

### Community 65 - "locorp.ts"
Cohesion: 0.16
Nodes (23): EndpointName, dayNum(), fileOf(), isLocorpRecruit(), isRecord(), LocorpBoard, LocorpId, LocorpItem (+15 more)

### Community 66 - "sh-ocr.ts"
Cohesion: 0.30
Nodes (13): agreedRentRows(), between(), digits(), hasRentTable(), isLocationPage(), jeonseOf(), rentRows(), shOcrAmounts() (+5 more)

### Community 67 - "applyhome-sale.ts"
Cohesion: 0.09
Nodes (58): ApplyhomeItem, ApplyhomeOp, ApplyhomeRentModel, isApplyhomeRental(), isRecord(), normalizeApplyhome(), parseApplyhomeResponse(), ApplyhomeModel (+50 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 69 - "notices.ts"
Cohesion: 0.17
Nodes (15): fetchDetail(), FileRow, fillWebAmounts(), HouseTypeRow, num(), PAGE_SIZE, PdfAmountRow, RoundRow (+7 more)

### Community 70 - "competition.ts"
Cohesion: 0.13
Nodes (20): CANC_KINDS, CompetitionCandidate, competitionOp, CompetitionRow, CompetitionStats, CompetitionStore, CompetitionWrite, isRecord() (+12 more)

### Community 71 - "(notices)/index.tsx"
Cohesion: 0.13
Nodes (13): CATEGORY, DEPOSITS, NO_FILTER, REGIONS, RENTS, SORT, STATUS, styles (+5 more)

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
Cohesion: 0.15
Nodes (21): 마이홈포털 상세 화면에서 주택형별 금액 읽기 (2026-12-22), amountRange, areaNear(), GROUP_WORDS, groupWords(), lines(), nameScore(), narrow() (+13 more)

### Community 76 - "data/calendar.ts"
Cohesion: 0.21
Nodes (15): fetchMonth(), MonthState, useCalendarMonth(), NoticeCardRow, CalendarEvent, calendarEvents(), CalendarNotice, CalendarTone (+7 more)

### Community 77 - "juso.ts"
Cohesion: 0.12
Nodes (25): addressTarget, geocodeQuery(), withoutRenamedGu(), createJusoGeocoder(), call(), coordOf(), geocode(), search() (+17 more)

### Community 78 - "export-privacy.mjs"
Cohesion: 0.22
Nodes (7): dest, here, left, lines, md, p, src

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 80 - "data-audit.ts"
Cohesion: 0.10
Nodes (20): args, bad, byIds(), Card, cards, chunk(), db, dup (+12 more)

### Community 81 - "elyes-ocr.ts"
Cohesion: 0.19
Nodes (22): cellLines(), Columns, dayNum(), ElyesOcrResult, ElyesOcrUnit, elyesScheduleCells(), isMoney(), isoDate() (+14 more)

### Community 83 - "groups.ts"
Cohesion: 0.12
Nodes (13): 1. 화면 구성, 2. 목록 카드 필드 (실제 관찰), 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미), Grouped, GroupUnit (+5 more)

### Community 86 - "pdf-amounts.ts"
Cohesion: 0.16
Nodes (25): amountTokens(), areaOfSum(), at(), DEPOSIT_RANGE, inRange(), multiplierOf(), NAME, nameOf() (+17 more)

### Community 87 - "client.ts"
Cohesion: 0.16
Nodes (14): JusoGeocoderOptions, ApiClientOptions, BYTE_HOSTS, createApiClient(), call(), getBytes(), once(), ENDPOINTS (+6 more)

### Community 88 - "labels.ts"
Cohesion: 0.20
Nodes (18): steps(), fetchPage(), toCard(), agencyShort(), areasLabel(), homeTypeFilter(), homeTypesOf(), mergeRounds() (+10 more)

### Community 89 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.14
Nodes (14): SH 공고문 OCR (2026-12-22), 공고 수집 파이프라인 (M2), 공고문 PDF 금액표 (2026-12-21), 구조, 그림 표 OCR: 청년안심주택 (2026-12-22), 남은 일, 누락 점검, 로컬 실행 (+6 more)

### Community 90 - "compare.ts"
Cohesion: 0.40
Nodes (9): compareDates(), compareNumbers(), datesIn(), hasNumber(), kstDay(), pageText(), receptionPeriods(), sanity() (+1 more)

### Community 91 - "map.ts"
Cohesion: 0.15
Nodes (18): CardTag, fetchChances(), fetchPastRows(), toChanceRow(), withChances(), fetchCards(), fetchMap(), MapData (+10 more)

### Community 92 - "수집 누락 점검"
Cohesion: 0.20
Nodes (10): 결과 (2026-12-20, 로컬 DB 749건), 매일 자동 점검 (2026-12-21), 매일 점검 3가지 (2026-12-24), 무엇을 대조하나, 보완 후 (2026-12-20, 같은 날), 보완 후 (2026-12-20, 같은 날), 새 출처 후보 (수집 전 robots.txt·약관 검토와 사용자 승인), 수집 누락 점검 (+2 more)

### Community 93 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.25
Nodes (8): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 4. 마일스톤, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 94 - "MapCanvas"
Cohesion: 0.18
Nodes (13): Bubble(), CountMarker(), MapCanvas, MapCanvasHandle, MapCanvasProps, MapMarker, styles, MapCanvas (+5 more)

### Community 95 - "공고 정보 채움률 (2026-12-21, 앱에 보이는 공고)"
Cohesion: 0.22
Nodes (9): LH 매입임대 공급 지역 (2026-12-21), LH 위치 보완 (2026-12-21), 공고 정보 채움률 (2026-12-21, 앱에 보이는 공고), 금액·자격·SH OCR (2026-12-22), 금액 채움률 정정과 주택형별 금액 (2026-12-22), 당첨자 발표일: 공고문 PDF 읽기 (2026-12-22), 엘리스·LH 발표일 (2026-12-22), 지방공사·GH 위치: 공고문 PDF·주택목록 엑셀 읽기 (2026-12-21) (+1 more)

### Community 96 - "check"
Cohesion: 0.25
Nodes (9): amounts, applyhomeItems(), check(), checkMyhomeAmounts(), get(), num(), results, sourceUrl() (+1 more)

### Community 97 - "pdf-areas.ts"
Cohesion: 0.21
Nodes (13): areasFromListCells(), areasFromNoticeText(), FULL_ADDRESS, inflateRaw(), LIST_CELL, ranked(), sameSido(), unzip() (+5 more)

### Community 100 - "추천 패키지 (M4)"
Cohesion: 0.25
Nodes (8): 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정, RecoEvent

### Community 101 - "run-sh.mjs"
Cohesion: 0.19
Nodes (25): sharp, GAP_MS, rpc(), run(), sleep(), tesseract(), UA, prepareForOcr() (+17 more)

### Community 103 - "expo-router"
Cohesion: 0.19
Nodes (11): close(), POINTS, styles, HomeLayout(), TabsLayout(), MeLayout(), NoticesLayout(), SavedLayout() (+3 more)

### Community 104 - "elyes-ocr/package.json"
Cohesion: 0.19
Nodes (12): @napi-rs/canvas, pdfjs-dist, dependencies, @napi-rs/canvas@^1.2.1, pdfjs-dist@^6.5.438, sharp@0.34.5, unpdf@^3.1.0, description (+4 more)

### Community 105 - "probe-apis.mjs"
Cohesion: 0.25
Nodes (4): name(), now, probes, results

### Community 106 - "데이터 소스 명세"
Cohesion: 0.13
Nodes (15): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+7 more)

### Community 107 - "app/_layout.tsx"
Cohesion: 0.18
Nodes (14): FONTS, Root(), RootLayout(), SHEET, useBackToExit(), APPEARANCE_OPTIONS, AppearanceMode, apply() (+6 more)

### Community 108 - "reco/src/index.ts"
Cohesion: 0.08
Nodes (44): AGENCY, basisText(), Breakdown(), count(), Cutoffs(), METHOD_NOTE, MoreRow(), names() (+36 more)

### Community 109 - "data/profile.ts"
Cohesion: 0.15
Nodes (15): resetCollections(), COLUMNS, deleteMyData(), fromRow(), listeners, load(), ProfileState, saveProfile() (+7 more)

### Community 110 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 111 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 112 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 113 - "자격 조건 추출 (M3)"
Cohesion: 0.20
Nodes (10): 색 (라이트 / 다크), 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`) (+2 more)

### Community 114 - "db.ts"
Cohesion: 0.43
Nodes (6): dbNotices(), Conn, connect(), headers(), rows(), rpc()

### Community 119 - "myhome-web.test.ts"
Cohesion: 0.21
Nodes (8): parseMyhomeAmounts(), positive(), getText(), myhomeAmountCandidates(), rent, setMyhomeAmounts(), MyhomeAmountStore, runMyhomeAmounts()

### Community 122 - "pdf-schedule.ts"
Cohesion: 0.53
Nodes (3): isoOf(), pad(), winnerFromNoticeText()

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 756 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `체크리스트` connect `useTokens` to `design.tsx`, `notice-row.tsx`, `applyhome-sale.ts`, `data/behavior.ts`, `juso.ts`, `region.ts`, `map.ts`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`?**
  _High betweenness centrality (0.219) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lh-demand.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13405797101449277 - nodes in this community are weakly interconnected._
- **Why does `runLocorpPdf()` connect `applyhome-sale.ts` to `useTokens`, `soco.ts`, `locorp.ts`, `extract.ts`, `ok`, `pipeline.ts`?**
  _High betweenness centrality (0.164) - this node is a cross-community bridge._
- **Should `useTokens` be split into smaller, more focused modules?**
  _Cohesion score 0.09227614490772386 - nodes in this community are weakly interconnected._
- **Why does `AppText()` connect `useTokens` to `notice-row.tsx`, `design.tsx`, `expo-router`, `(notices)/index.tsx`, `[id].tsx`, `reco/src/index.ts`, `home-art.tsx`, `(me)/index.tsx`, `shared/src/index.ts`, `data/push.ts`, `MapCanvas`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
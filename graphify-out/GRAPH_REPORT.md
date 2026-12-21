# Graph Report - homeComing  (2026-12-21)

## Corpus Check
- 252 files · ~316,372 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: .otf 5, (none) 4, .example 2)

## Summary
- 1595 nodes · 4106 edges · 109 communities (88 shown, 21 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 77 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e24170d4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ui/index.ts
- useTokens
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
- onboarding.tsx
- mobile/tsconfig.json
- scripts
- Welcome to your Expo app 👋
- devDependencies
- AGENTS.md
- reco/tsconfig.json
- shared/tsconfig.json
- tokens.ts
- steps
- data/push.ts
- data/behavior.ts
- src/testing.ts
- 개인정보 처리방침
- mobile/package.json
- notices.ts
- compare.tsx
- 스토어 등록 정보 초안 (M10)
- make-icons.mjs
- 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)
- score.ts
- ingest/types.ts
- .claude/CLAUDE.md
- supabase/README.md
- delete-account/index.ts
- M2b 기관 게시판 수집 검토 (2026-12-19)
- 공공데이터 제공신청서 초안 (3건)
- 공고 수집 파이프라인 (M2)
- reco/src/index.ts
- [id].tsx
- zip9home 수집 로직 분석과 이식 (2026-12-19)
- 프로젝트 규칙
- ok
- reco/src/index.ts
- color.ts
- elyes-ocr.ts
- LICENSE-Pretendard.md
- gh.ts
- src/behavior.ts
- data/calendar.ts
- 추천 패키지 (M4)
- 01-first-launch.yaml
- 02-detail-bookmark-compare.yaml
- .maestro/README.md
- Result
- pipeline.ts
- soco.ts
- expo-font
- 03-personalize-toggle.yaml
- expo-image@~58.0.19
- cluster.ts
- expo-splash-screen
- 데이터 소스 명세
- expo-system-ui@~58.0.7
- 04-onboarding-answer.yaml
- react
- design.tsx
- juso.ts
- probe-apis.mjs
- config.yaml
- ingest-pdf/index.ts
- ingest/types.ts
- expo-device
- groups.ts
- expo-linking@~58.0.17
- react-native-screens@~4.31.0
- geo.test.ts
- client.ts
- pipeline.test.ts
- expo@~58.1.4
- expo-status-bar@~58.0.6
- @homecoming/reco@*
- recommend.ts
- @homecoming/shared@*
- rank.ts
- labels.ts
- react-dom@19.3.0
- @react-native-async-storage/async-storage
- react-native-maps
- react-native-safe-area-context
- 수집 누락 점검
- run.mjs
- map.ts
- export-privacy.mjs
- elyes-ocr/package.json
- auditGh
- 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)
- 벤치마크: public-home.com (공공주택알리미)
- applyhome

## God Nodes (most connected - your core abstractions)
1. `useTokens()` - 75 edges
2. `AppText()` - 69 edges
3. `cleanText()` - 53 edges
4. `runIngest()` - 53 edges
5. `ok()` - 49 edges
6. `err()` - 40 edges
7. `react-native` - 38 edges
8. `Button()` - 36 edges
9. `parseDate()` - 32 edges
10. `react` - 30 edges

## Surprising Connections (you probably didn't know these)
- `구조` --references--> `ok()`  [INFERRED]
  docs/ingest.md → supabase/functions/_shared/ingest/types.ts
- `자격 판정` --references--> `ok()`  [INFERRED]
  docs/reco.md → supabase/functions/_shared/ingest/types.ts
- `체크리스트` --references--> `DdayBadge()`  [INFERRED]
  docs/plan.md → apps/mobile/src/ui/dday-badge.tsx
- `체크리스트` --references--> `Timeline()`  [INFERRED]
  docs/plan.md → apps/mobile/src/ui/timeline.tsx
- `체크리스트` --references--> `FeatureSource`  [INFERRED]
  docs/plan.md → packages/reco/src/behavior.ts

## Import Cycles
- None detected.

## Communities (109 total, 21 thin omitted)

### Community 0 - "ui/index.ts"
Cohesion: 0.18
Nodes (14): FONTS, Root(), RootLayout(), SHEET, useBackToExit(), HomeLayout(), TabsLayout(), MeLayout() (+6 more)

### Community 1 - "useTokens"
Cohesion: 0.11
Nodes (47): CalendarScreen(), styles, TONES, WEEK, Match(), Privacy(), styles, close() (+39 more)

### Community 2 - "Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱"
Cohesion: 0.14
Nodes (13): Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱, 데이터 모델 (초안. 공식 명세를 확인한 뒤 확정), 데이터 소스 (공식 출처만), 사용할 Claude Code 도구와 역할 분담 (호환성 규칙 포함), 역할과 목표, 완료 기준, 진행 방식, (참고) 0단계: 터미널에서 미리 설치 (+5 more)

### Community 3 - "cleanText"
Cohesion: 0.12
Nodes (26): ApplyhomeItem, isRecord(), parseApplyhomeResponse(), ApplyhomeModel, ApplyhomeSaleOp, category(), dropCoveredByLh(), isLhOnly() (+18 more)

### Community 4 - "extract.ts"
Cohesion: 0.07
Nodes (40): 남은 일, 세 겹으로 채운다, 유형 기준 (법령 근거), 자격 조건 추출 (M3), 저장 (migration `…000800_eligibility_groups.sql`), 정확도 (2026-12-19), 추출 규칙 (`eligibility/extract.ts`), holdout (+32 more)

### Community 5 - "elyes.ts"
Cohesion: 0.15
Nodes (23): COMPLEX_REGION, DATE, dayBefore(), ELYES_VIEW_URL, ElyesItem, elyesRegion(), ElyesTitle, ENTITIES (+15 more)

### Community 6 - "expo"
Cohesion: 0.07
Nodes (29): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, usesNonExemptEncryption (+21 more)

### Community 7 - "coverage-audit.ts"
Cohesion: 0.13
Nodes (14): args, DbNotice, dbNotices(), mobileEnv(), Section, sections, since, SKIP_BOARDS (+6 more)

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

### Community 13 - "cleanText"
Cohesion: 0.17
Nodes (38): ApplyhomeOp, isApplyhomeRental(), normalizeApplyhome(), saleRounds(), toRounds(), yearMonth(), byLabel(), common() (+30 more)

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
Cohesion: 0.07
Nodes (56): answered(), BirthStep(), ChipGrid(), Choices(), easeOut, Onboarding(), StepBody(), styles (+48 more)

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
Cohesion: 0.07
Nodes (54): AlertCard(), AlertCardProps, styles, ButtonProps, look, styles, ChoiceProps, styles (+46 more)

### Community 28 - "steps"
Cohesion: 0.06
Nodes (31): concurrency, cancel-in-progress, group, NODE_NO_WARNINGS, OCR_LIMIT, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, limit (+23 more)

### Community 29 - "data/push.ts"
Cohesion: 0.13
Nodes (29): AlertsSheet(), close(), styles, Alerts(), effectiveOffsets(), EMPTY, enableAlerts(), getPermission() (+21 more)

### Community 30 - "data/behavior.ts"
Cohesion: 0.16
Nodes (16): BehaviorState, COLD_START_EVENTS, EventRow, fetchPreferences(), listeners, loadEnabled(), num(), setPersonalize() (+8 more)

### Community 31 - "src/testing.ts"
Cohesion: 0.36
Nodes (8): p, eligibility(), events(), notice(), NOW, profile(), youth, youthRule

### Community 32 - "개인정보 처리방침"
Cohesion: 0.15
Nodes (12): 10. 개인정보 보호책임자, 11. 처리방침 변경, 1. 처리하는 목적, 2. 처리하는 항목, 3. 보유 기간과 파기, 4. 제3자 제공, 5. 처리 위탁과 국외 이전, 6. 이용자의 권리 (+4 more)

### Community 33 - "mobile/package.json"
Cohesion: 0.15
Nodes (12): @expo/ui@~58.2.0, expo-web-browser@~58.1.0, react-native-gesture-handler@~3.3.0, react-native-worklets@0.13.3, main, name, private, version (+4 more)

### Community 34 - "notices.ts"
Cohesion: 0.13
Nodes (16): CATEGORY, REGIONS, SORT_LABEL, STATUS, styles, CategoryFilter, fetchDetail(), FileRow (+8 more)

### Community 35 - "compare.tsx"
Cohesion: 0.11
Nodes (27): area(), bestIndex(), CompareScreen(), ELIGIBILITY_LABEL, Line, styles, toRecoProfile(), styles (+19 more)

### Community 36 - "스토어 등록 정보 초안 (M10)"
Cohesion: 0.20
Nodes (9): Google Play 데이터 보안, 공통, 설명, 스크린샷 (6.9형 iPhone 1320×2868 / Play 휴대전화 1080×1920 이상), 스토어 등록 정보 초안 (M10), 심사 메모 (App Review Notes), 앱 개인정보 (App Store "앱이 수집하는 데이터"), 키워드 (iOS, 100자 이내, 쉼표 구분·띄어쓰기 없음) (+1 more)

### Community 37 - "make-icons.mjs"
Cohesion: 0.14
Nodes (16): ACCENT, cover(), DOT, glyph(), here, HOUSE, lightBlock, mix() (+8 more)

### Community 38 - "구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)"
Cohesion: 0.29
Nodes (7): 1. 요구사항 재정리, 2. 코드 패턴 근거, 3. 아키텍처 개요, 5. 위험, 6. 사용자가 해야 할 일, 7. 다음 행동, 구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)

### Community 39 - "score.ts"
Cohesion: 0.35
Nodes (11): areaFit(), budgetFit(), clamp01(), Config, freshness(), kstDay(), regionFit(), scoreNotice() (+3 more)

### Community 40 - "ingest/types.ts"
Cohesion: 0.13
Nodes (23): EligibilityPayload, baseTitle(), dedupe(), enrich(), fill(), isNewer(), keyOf(), linkCorrections() (+15 more)

### Community 43 - "delete-account/index.ts"
Cohesion: 0.24
Nodes (3): AccountDeps, AccountResult, runDeleteAccount()

### Community 45 - "M2b 기관 게시판 수집 검토 (2026-12-19)"
Cohesion: 0.22
Nodes (8): GH, iH, M2b 기관 게시판 수집 검토 (2026-12-19), SH, 기관별 상세, 서울 청년안심주택, 승인 시 수집 조건 (청년안심주택), 요약

### Community 46 - "공공데이터 제공신청서 초안 (3건)"
Cohesion: 0.25
Nodes (8): 1. 서울주택도시공사 (SH), 2. 경기주택도시공사 (GH), 3. 서울특별시 (청년안심주택), 4~6. 광역 지방공사 (광주·전남·강원) — 2026-12-21 추가, 공공데이터 제공신청서 초안 (6건), 공통 문구 (모든 건에 같이 사용), 제출 후, 진행 기록

### Community 47 - "공고 수집 파이프라인 (M2)"
Cohesion: 0.15
Nodes (13): 공고 수집 파이프라인 (M2), 광역 지방공사 임대 게시판 (2026-12-20), 구조, 규칙, 남은 일, 누락 점검, 로컬 실행, 롯데 엘리스 (2026-12-20) (+5 more)

### Community 48 - "reco/src/index.ts"
Cohesion: 0.21
Nodes (15): GROUP_LABEL, matchRegion(), normalizeSido(), parseRegion(), Region, RegionMatch, SHORT, shortSido() (+7 more)

### Community 49 - "[id].tsx"
Cohesion: 0.11
Nodes (35): areaLabel(), BookmarkButton(), Detail(), FileLink(), Group, groupsOf(), NoticeDetailScreen(), prices() (+27 more)

### Community 50 - "zip9home 수집 로직 분석과 이식 (2026-12-19)"
Cohesion: 0.40
Nodes (5): zip9home 수집 로직 분석과 이식 (2026-12-19), zip9home에서 그대로 가져온 판단, 보완한 점 (zip9home에 없던 것), 실측 (로컬, 2026-12-19), 출처별 비교

### Community 51 - "프로젝트 규칙"
Cohesion: 0.50
Nodes (4): graphify, 디자인 (최우선), 문서, 프로젝트 규칙

### Community 52 - "ok"
Cohesion: 0.20
Nodes (20): pending(), save(), ghDetailedIds(), lhDetailedPanIds(), locorpDetailedIds(), setEligibility(), shDetailedIds(), upsert() (+12 more)

### Community 53 - "reco/src/index.ts"
Cohesion: 0.18
Nodes (17): 2. 목록 카드 필드 (실제 관찰), bracketLevel(), Config, count(), eok(), evaluateRule(), kstYear(), possibleAges() (+9 more)

### Community 54 - "color.ts"
Cohesion: 0.48
Nodes (5): channel(), contrastRatio(), parseHex(), relativeLuminance(), schemes

### Community 55 - "elyes-ocr.ts"
Cohesion: 0.21
Nodes (18): Columns, dayNum(), ElyesOcrResult, ElyesOcrUnit, isMoney(), isoDate(), moneyOf(), pad() (+10 more)

### Community 57 - "gh.ts"
Cohesion: 0.08
Nodes (48): bodySubscription(), fileKind(), GH_BOARDS, GhBoard, ghCategory(), GhDetail, ghDetailUrl(), ghKey() (+40 more)

### Community 58 - "src/behavior.ts"
Cohesion: 0.23
Nodes (13): band(), BEHAVIOR_REASONS, behaviorMultiplier(), behaviorReason(), buildPreferences(), Config, DIMS, noticeFeatures() (+5 more)

### Community 59 - "data/calendar.ts"
Cohesion: 0.22
Nodes (14): fetchMonth(), MonthState, Row, useCalendarMonth(), RoundRow, CalendarEvent, calendarEvents(), CalendarRound (+6 more)

### Community 60 - "추천 패키지 (M4)"
Cohesion: 0.18
Nodes (12): NoticeDetail, 남은 일, 순위, 자격 판정, 점수 (0~100), 추천 패키지 (M4), 테스트, 행동 보정 (+4 more)

### Community 61 - "01-first-launch.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 62 - "02-detail-bookmark-compare.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 64 - "Result"
Cohesion: 0.18
Nodes (6): ApiClient, IngestOptions, IngestStore, runGhPdf(), runLocorpPdf(), Result

### Community 65 - "pipeline.ts"
Cohesion: 0.10
Nodes (43): auditSh(), EndpointName, cell(), parseGhList(), LhBlocks, dayNum(), isLocorpRecruit(), isRecord() (+35 more)

### Community 66 - "soco.ts"
Cohesion: 0.22
Nodes (17): bulletFields(), ENTITIES, guFromCode(), isoDate(), isRecord(), normalizeSoco(), pad(), parseSocoList() (+9 more)

### Community 68 - "03-personalize-toggle.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 70 - "cluster.ts"
Cohesion: 0.22
Nodes (11): cellSize(), Cluster, CLUSTER_COLUMNS, clusterPoints(), KOREA_REGION, MapPoint, MapPointRow, MapSpot (+3 more)

### Community 72 - "데이터 소스 명세"
Cohesion: 0.14
Nodes (15): 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅, 2-1. 분양임대공고문 조회: 목록, 2-2. 분양임대공고별 상세정보 조회, 2-3. 분양임대공고별 공급정보 조회, 2. LH (한국토지주택공사) API 3종 ✅, 3. 보강 후보 (M9 이후), 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견), 5. 수집 전략 (초안) (+7 more)

### Community 74 - "04-onboarding-answer.yaml"
Cohesion: 0.50
Nodes (3): appId, name, tags

### Community 75 - "react"
Cohesion: 0.22
Nodes (9): easeOut, MapScreen(), styles, Summary(), Bubble(), MapCanvas, MapCanvasProps, cardShadow() (+1 more)

### Community 76 - "design.tsx"
Cohesion: 0.13
Nodes (18): FILTERS, inDays(), PreviewScreen(), sampleNotices(), Section(), styles, SWATCHES, TYPE_SAMPLES (+10 more)

### Community 77 - "juso.ts"
Cohesion: 0.18
Nodes (14): createJusoGeocoder(), call(), geocode(), GeocodeOutcome, JUSO_ENDPOINTS, JusoBody, JusoCommon, JusoGeocoder (+6 more)

### Community 78 - "probe-apis.mjs"
Cohesion: 0.25
Nodes (3): now, probes, results

### Community 79 - "config.yaml"
Cohesion: 0.50
Nodes (3): executionOrder, continueOnFailure, flows

### Community 80 - "ingest-pdf/index.ts"
Cohesion: 0.17
Nodes (6): lhDetailedPanIds(), upsert(), intIn(), safeEqual(), PdfCandidate, LogEvent

### Community 81 - "ingest/types.ts"
Cohesion: 0.11
Nodes (25): contentHash(), stableStringify(), isRecord(), lhDetailParams(), LhListItem, parseLhBlocks(), parseLhList(), detail (+17 more)

### Community 83 - "groups.ts"
Cohesion: 0.20
Nodes (6): Grouped, GroupUnit, Labeled, NoticeGroup, NoticeGroups, UnitOwned

### Community 86 - "geo.test.ts"
Cohesion: 0.26
Nodes (6): geocodeQuery(), GeoPointRow, GeoStats, GeoStatus, GeoStore, runGeocode()

### Community 87 - "client.ts"
Cohesion: 0.18
Nodes (9): JusoGeocoderOptions, ApiClientOptions, BYTE_HOSTS, ENDPOINTS, KEY_PARAM, MAX_FILE_BYTES, normalizeServiceKey(), xmlErrorMessage() (+1 more)

### Community 88 - "pipeline.test.ts"
Cohesion: 0.18
Nodes (11): Call, eligibilityStore(), emptyLh, emptyMyhome, fakeStore(), fixtures, ghHtml, locorpPdfCandidates() (+3 more)

### Community 92 - "recommend.ts"
Cohesion: 0.18
Nodes (13): ListItem, NoticeCardRow, fetchCandidates(), fetchRecoItems(), num(), RecoItem, RecoState, Row (+5 more)

### Community 94 - "rank.ts"
Cohesion: 0.13
Nodes (20): EligibilityListProps, 4. 마일스톤, evaluateEligibility(), eligibilityLines(), FIELD_LABEL, rankNotices(), RECO_DISCLAIMER, STATUS_LINE (+12 more)

### Community 95 - "labels.ts"
Cohesion: 0.43
Nodes (6): agencyShort(), publicAgencyShort(), regionLabel(), ROUND_LABEL, SIDO, sidoShort()

### Community 100 - "수집 누락 점검"
Cohesion: 0.33
Nodes (6): 결과 (2026-12-20, 로컬 DB 749건), 보완 후 (2026-12-20, 같은 날), 보완 후 (2026-12-20, 같은 날), 수집 누락 점검, 지방공사 임대 공고 점검 (2026-12-20), 해석 (보완 전)

### Community 101 - "run.mjs"
Cohesion: 0.27
Nodes (10): prepareForOcr(), allowed(), getImage(), getText(), imageUrls(), main(), ocrNotice(), rpc() (+2 more)

### Community 102 - "map.ts"
Cohesion: 0.31
Nodes (10): fetchMap(), MapData, State, useMapData(), fetchPage(), toCard(), useNoticeList(), MapPlacement (+2 more)

### Community 103 - "export-privacy.mjs"
Cohesion: 0.20
Nodes (7): dest, here, left, lines, md, p, src

### Community 104 - "elyes-ocr/package.json"
Cohesion: 0.29
Nodes (7): sharp, dependencies, sharp@0.34.5, description, name, private, type

### Community 105 - "auditGh"
Cohesion: 0.43
Nodes (8): auditElyes(), auditGh(), auditSoco(), board(), day(), form(), report(), sleep()

### Community 106 - "7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)"
Cohesion: 0.29
Nodes (7): 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`), LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음), LH 목록 ✅, LH 상세 ✅ (`getLeaseNoticeDtlInfo1`), 결정 (2026-12-19), 마이홈, 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))

### Community 107 - "벤치마크: public-home.com (공공주택알리미)"
Cohesion: 0.40
Nodes (5): 1. 화면 구성, 3. 공고 상세 구성 (실제 관찰, LH 공고 1건), 4. 데이터 출처 단서, 5. 우리 앱의 차별점 (기획 메모), 벤치마크: public-home.com (공공주택알리미)

### Community 108 - "applyhome"
Cohesion: 0.50
Nodes (4): 무엇을 대조하나, applyhome(), auditApplyhome(), squash()

## Knowledge Gaps
- **4 isolated node(s):** `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 554 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `체크리스트` connect `useTokens` to `Result`, `compare.tsx`, `구현 계획: 공공주택 공고 추천·알림 앱 (가칭 집알림)`, `map.ts`, `design.tsx`, `juso.ts`, `reco/src/index.ts`, `src/behavior.ts`, `data/behavior.ts`?**
  _High betweenness centrality (0.317) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `runIngest()` (e.g. with `.calls()` and `.get()`) actually correct?**
  _`runIngest()` has 10 INFERRED edges - model-reasoned connections that need verification._
- **What connects `expo/tsconfig.base`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `useTokens` be split into smaller, more focused modules?**
  _Cohesion score 0.1069182389937107 - nodes in this community are weakly interconnected._
- **Why does `runLocorpPdf()` connect `Result` to `useTokens`, `pipeline.ts`, `extract.ts`, `cleanText`, `공고 수집 파이프라인 (M2)`, `ingest-pdf/index.ts`, `pipeline.test.ts`?**
  _High betweenness centrality (0.233) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ok()` (e.g. with `구조` and `자격 판정`) actually correct?**
  _`ok()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Claude Code 입력용 프롬프트 — 공공주택 공고 추천·알림 앱` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
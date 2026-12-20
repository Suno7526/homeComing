# E2E (Maestro)

핵심 흐름 4개. 화면 문구(접근성 라벨 포함)와 `testID`(`notice-card`, `personalize-switch`)로 요소를 찾는다.

| 흐름 | 확인하는 것 |
|---|---|
| `01-first-launch` | 첫 실행에 온보딩이 뜨고, 나중에 하면 추천 홈. 다시 켜면 온보딩을 또 띄우지 않음 |
| `02-detail-bookmark-compare` | 목록 → 상세 → 관심·비교 담기 → 관심 탭 → 비교 화면 |
| `03-personalize-toggle` | 내 정보 "내 활동 반영" 끄기·켜기, 다시 켜도 설정 유지 |
| `04-onboarding-answer` | 출생연도만 답하고 나머지 건너뛰기 → 저장 → 내 정보에 표시 |

## 돌리는 법

1. Maestro 설치: <https://docs.maestro.dev> (Java 17+ 필요)
2. 개발 빌드를 시뮬레이터·에뮬레이터·기기에 설치 (`npx expo run:ios` / `npx expo run:android` 또는 EAS `development` 빌드)
3. 로컬 Supabase가 켜져 있고 공고가 수집돼 있어야 한다 (카드가 0개면 02가 실패)
4. 실행 (`APP_ID`는 app.json의 iOS 번들 ID / Android 패키지 이름):

```sh
npm run e2e -w apps/mobile -- -e APP_ID=kr.jibalim.app
```

`clearState: true`로 시작하므로 기기에 남은 설정·관심은 지워진다. 04는 익명 사용자와 프로필을 로컬 DB에 만든다.

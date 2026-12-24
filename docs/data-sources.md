# 데이터 소스 명세

- 확인일: 2026-12-19. 공공데이터포털(data.go.kr) 데이터셋 페이지를 직접 열람해 확인
- 표기: ✅ 페이지에서 확인 / ⚠️ 실제 호출로 확인 필요 / ❌ 없음
- 인증키: `.env`의 `DATA_GO_KR_SERVICE_KEY` (포털 회원가입 후 활용신청. 아래 API는 모두 **자동승인**)

## 우선순위 요약

| 순위 | 소스 | 역할 |
|---|---|---|
| 1 | 마이홈포털 공공주택 모집공고 (국토교통부) | **전 기관 통합 목록**: 모집 시작·종료일, 최소 보증금·월세, 주소 |
| 2 | LH 분양임대공고문 조회 + 상세정보 + 공급정보 | LH 공고의 **순위별 일정, 주택형별 금액·면적, 접수처** |
| 3 | 청약홈 분양정보 (한국부동산원) | 공공분양 보강 (M9 이후 검토) |
| 4 | 든든전세 모집공고 (HUG) | 전세형 보강 (M9 이후 검토) |
| — | SH·GH·서울 청년안심주택 | data.go.kr 전용 API ❌. **마이홈 통합 목록에도 없음 (2026-12-19 실측)** → 별도 결정 필요 |

> 2026-12-19 실측 결과는 맨 아래 **7절**에 있다. 7절이 이 문서의 ⚠️ 항목보다 우선한다.

---

## 1. 국토교통부_마이홈포털 공공주택 모집공고 조회 서비스 ✅

- 데이터셋: https://www.data.go.kr/data/15108420/openapi.do
- Base URL: `https://apis.data.go.kr/1613000/HWSPR02`
- 형식 JSON / 무료 / 실시간 / 이용허락범위 제한 없음 / 자동승인
- 트래픽: **개발계정 1,000건/일** (운영계정은 활용사례 등록 후 증량 신청)
- 참고문서: `붙임1. 요청 파라미터 코드(공공주택 모집공고)_260701.xlsx` (코드표. 다운로드해 `docs/codes/`에 정리 ⚠️)

### GET `/rsdtRcritNtcList`: 공공임대주택 모집공고

요청: `serviceKey`*(필수), `brtcCode`(광역시도), `signguCode`(시군구), `numOfRows`(기본 10), `pageNo`(기본 1), `suplyTy`(공급유형), `houseTy`(주택유형), `lfstsTyAt`(전세형 여부), `bassMtRntchrgSe`(월임대료 구분), `yearMtBegin`·`yearMtEnd`(모집공고월 YYYYMM)

응답 item:

| 필드 | 의미 | 우리 스키마 |
|---|---|---|
| pblancId | 공고ID | source_notice_id |
| houseSn | 주택 일련번호 | 공고 안의 단지 구분 (공고:단지 = 1:N) |
| sttusNm | 상태명 | status_raw |
| pblancNm | 공고명 | title |
| suplyInsttNm | 공급기관명 | agency (LH/SH/GH… 구분 근거) |
| houseTyNm / suplyTyNm | 주택유형 / 공급유형 | supply_type |
| beforePblancId | 이전 공고 ID | 정정공고 연결 |
| rcritPblancDe | 모집공고일 | announce_date |
| beginDe / endDe | **모집 시작 / 종료일** | apply_start_at / apply_end_at |
| przwnerPresnatnDe | 당첨자발표일 | winner_announce_at |
| hsmpNm, brtcNm, signguNm, fullAdres, pnu | 단지명, 시도, 시군구, 주소, PNU | complex, region, address |
| totHshldCo, sumSuplyCo, suplyHoCo | 총세대, 공급호수, 공급호수(전세임대) | supply_count |
| rentGtn, mtRntchrg | 최소 임대보증금, 최소 월임대료 | deposit_min, monthly_rent_min |
| heatMthdNm | 난방방식 | heating |
| url, pcUrl, mobileUrl | 공고 URL, 마이홈 PC·모바일 URL | original_url |
| refrnc | 문의처 | contact |

에러코드: `00` 정상, `02` DB 에러, `03` 데이터 없음, `999` 기타

### GET `/ltRsdtRcritNtcList`: 공공분양주택 모집공고

요청 파라미터는 페이지에서 펼쳐 확인하지 못함 ⚠️ (임대와 같다고 가정하지 말 것).
응답은 임대와 거의 같다. 차이: `rentGtn`·`mtRntchrg`·`suplyTyNm`·`totHshldCo` 없음, **`enty`(최소 계약금)·`prtpay`(최소 중도금)·`surlus`(최소 잔금)** 있음.

### 한계
- 금액이 **최솟값**만 있다 (범위 최댓값 없음). → LH 공고는 LH 공급정보 API로 보강한다.
- 순위·회차별 일정, 서류 제출 일정이 없다.
- 자격 조건 필드가 없다.

---

## 2. LH (한국토지주택공사) API 3종 ✅

공통: 형식 JSON / 무료 / 실시간 / 이용허락범위 제한 없음 / 자동승인 / **개발계정 10,000건/일**

### 2-1. 분양임대공고문 조회: 목록
- 데이터셋: https://www.data.go.kr/data/15058530/openapi.do
- 요청주소: `https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1`
- 요청: `ServiceKey`*, `PG_SZ`*, `PAGE`*, `PAN_NT_ST_DT`*(공고게시일, `YYYY.MM.DD`), `CLSG_DT`*(공고마감일, `YYYY.MM.DD`), `PAN_NM`, `UPP_AIS_TP_CD`(공고유형), `CNP_CD`(지역코드), `PAN_SS`(공고상태)
- 공고유형코드: `01` 토지, `05` 분양주택, `06` 임대주택, `13` 주거복지, `22` 상가, `39` 신혼희망타운 → **수집 대상: 05, 06, 13, 39**
- 공고상태 값: 공고중, 접수중, 접수마감, 상담요청, 정정공고중
- 응답(명세표 기준): `SS_CODE`, `RS_DTTM`, `RNUM`, `UPP_AIS_TP_NM`, `AIS_TP_CD_NM`, `PAN_NM`, `CNP_CD_NM`, `PAN_SS`, `ALL_CNT`, `DTL_URL`
- ⚠️ 상세 API가 "목록 응답의 `PAN_ID`, `SPL_INF_TP_CD`, `CCR_CNNT_SYS_DS_CD`, `UPP_AIS_TP_CD`, `AIS_TP_CD`를 쓰라"고 하는데, 목록 명세표에는 이 필드가 빠져 있다. **실제 응답으로 확인해야 한다.** (`DTL_URL`의 `gv_param`에도 `PAN_ID`, `CCR_CNNT_SYS_DS_CD`가 들어 있어 대안 파싱이 가능하다.)

### 2-2. 분양임대공고별 상세정보 조회
- 데이터셋: https://www.data.go.kr/data/15057999/openapi.do
- 요청주소: `https://apis.data.go.kr/B552555/lhLeaseNoticeDtlInfo1/getLeaseNoticeDtlInfo1`
- 요청: `serviceKey`*, `SPL_INF_TP_CD`*(공급정보구분코드), `CCR_CNNT_SYS_DS_CD`*(고객센터연계시스템구분코드), `PAN_ID`*, `UPP_AIS_TP_CD`*, `AIS_TP_CD`
- 응답: 접수처 정보, 단지 정보, **일정 정보**(순위별 접수·서류 제출·발표로 추정). 페이지에 보인 필드는 `CTRT_PLC_ADR`, `CTRT_PLC_DTL_ADR`뿐이다. 나머지는 활용가이드 docx(`OpenAPI활용가이드_..._261123.docx`)에서 확인 ⚠️

### 2-3. 분양임대공고별 공급정보 조회
- 데이터셋: https://www.data.go.kr/data/15056765/openapi.do
- 공고별 주택형 목록. 블록(`dsList01`~`05`)마다 칸 이름 줄(`dsList01Nm` 등)이 함께 와서 칸의 뜻을 알려 준다 (2026-12-20 로컬 저장 원본 실측)
  - 임대: `LS_GMY` 임대보증금, `RFE`·`MM_RFE` 월임대료, `NOW_HSH_CNT` 금회공급
  - 분양: `SIL_AMT` 평균분양가격, `SIL_HSH_CNT` 금회공급. 일부 분양은 `LS_GMY`가 "평균분양가격(원)"이고 값이 "공고문 참조"
  - 분납: `ELY_DSU_AMT` 초기분납금
  - 주의: "평균분양가격(원)"인데 천 원 단위로 들어온 공고가 있다 (수원당수 B-3, 502000)

> 사전청약 전용 3종(15124599 / 15124603 / 15124601)도 있다. 사전청약은 현재 범위에서 제외한다.

---

## 3. 보강 후보 (M9 이후)

- 한국부동산원_청약홈 분양정보 조회 서비스: https://www.data.go.kr/data/15098547/openapi.do ⚠️ 미열람
- 주택도시보증공사_든든전세 모집공고: https://www.data.go.kr/data/15143827/openapi.do ⚠️ 미열람
- 한국토지주택공사_공공임대주택 단지정보 조회: https://www.data.go.kr/data/15058476/openapi.do (단지 좌표·시설 보강용) ⚠️ 미열람
- 한국토지주택공사_건설임대 당첨 합격점수(커트라인): https://www.data.go.kr/data/15160376/openapi.do (LH 국민·행복·영구임대의 경쟁률·합격선) — ✅ 2026-12-24 승인 확인. 오퍼레이션 이름은 `getCsrLsPwiPneScrInfo`, 필수 `CNP_NM`(시도 전체 이름), 한 번에 최대 1년, 5년 전까지. 쪽 나눔 없음

## 4. SH · GH · 서울 청년안심주택 ❌ (전용 공개 API 미발견)

- data.go.kr에서 "서울주택도시공사", "경기주택도시공사", "청년안심주택"으로 API 검색 → 결과 0건
- 다음 순서로 진행한다.
  1. 마이홈 `rsdtRcritNtcList` 실제 응답의 `suplyInsttNm`에 SH·GH가 나오는지 확인한다. 나오면 별도 수집이 필요 없다.
  2. 빠지는 기관이 있으면 해당 기관 공식 게시판의 robots.txt·약관을 확인한 뒤 보고한다. 하루 몇 회 이하 저빈도 수집 여부는 **사용자 승인 후** 결정한다.

## 5. 수집 전략 (초안)

```
pg_cron (06/12/18/23시 KST)
 └─ ingest-myhome      : 임대·분양 목록, yearMtBegin=이번달-1 ~ yearMtEnd=이번달+1, 전 페이지
 └─ ingest-lh-list     : PAN_NT_ST_DT=오늘-60일 ~ CLSG_DT=오늘+90일, 유형 05/06/13/39
     └─ ingest-lh-detail : 신규·변경 공고만 상세·공급정보 호출 (호출량 절약)
 └─ merge              : 마이홈 pblancId ↔ LH PAN_ID 매칭(공고명+공고일+지역 유사도), LH 상세가 있으면 우선
```

- 일일 호출량 예산: 마이홈 1,000건/일 안에서 4회 × (임대+분양) × 페이지 수(numOfRows=100 기준 수 페이지). 실제 건수를 확인한 뒤 조정 ⚠️
- 기준키 `(source, source_notice_id)` upsert, `beforePblancId`로 정정공고 체인 연결
- 원문 PDF는 링크만 저장한다. 자격 조건은 PDF 텍스트에서 추출한다 (별도 설계: M3/M5)

## 7. 실측 결과 (2026-12-19, `scripts/probe-apis.mjs`, 샘플은 `fixtures/`)

모든 호출이 HTTP 200으로 정상 응답했다. 인증키는 Encoding 값을 디코드한 뒤 `URLSearchParams`로 다시 인코딩해 전송한다.

### 마이홈
- 응답 경로: `response.header.resultCode`(`00`) / `response.body.{totalCount, item[]}`
- 임대 (공고월 2026-11~12): totalCount 102. **item은 단지 단위**라서 고유 공고(`pblancId`)는 45개다.
  - 공급기관: LH 97, 안양도시공사 2, 전북개발공사 1 → **SH·GH·청년안심주택은 포함되지 않는다**
  - 공급유형: 매입임대, 행복주택, 장기전세, 영구임대, 국민임대, 통합공공임대, 50년임대
  - 상태(`sttusNm`): 일반공고 / 정정공고 (접수중·마감 같은 진행 상태가 아니다 → 진행 상태는 날짜로 계산한다)
- 분양: totalCount 7, 모두 LH
- 날짜 형식: `YYYYMMDD` (`rcritPblancDe`, `beginDe`, `endDe`, `przwnerPresnatnDe`)
- **`pblancId`는 LH `PAN_ID`와 다른 번호다.** 대신 `url`의 쿼리에 `panId`, `ccrCnntSysDsCd`, `uppAisTpCd`, `aisTpCd`가 들어 있다 → **LH 공고와 정확히 매칭할 수 있다** (유사도 매칭 불필요)

### LH 목록 ✅
- 응답은 배열 `[{dsSch:[…]}, {dsList:[…]}]`
- **dsList에 `PAN_ID`, `SPL_INF_TP_CD`, `CCR_CNNT_SYS_DS_CD`, `UPP_AIS_TP_CD`, `AIS_TP_CD`가 실제로 있다** (명세표에서만 빠져 있었음). 그 밖에 `PAN_DT`, `PAN_NT_ST_DT`, `CLSG_DT`, `DTL_URL_MOB`도 있다.
- 임대(06), 최근 30일 게시~60일 내 마감 조건: ALL_CNT 177. PAN_SS 값: 공고중, 접수중, 접수마감, 정정공고중

### LH 상세 ✅ (`getLeaseNoticeDtlInfo1`)
응답 블록 (`…Nm` 블록은 같은 구조의 한글 헤더 행):
- `dsSplScdl`: **일정**. `SBSC_ACP_ST_DT`·`SBSC_ACP_CLSG_DT`(청약 접수 시작·마감 `YYYY.MM.DD`), `ACP_DTTM`(접수 시각 범위 텍스트, 예 `2026.09.30 10:00 ~ 2026.09.30 16:10`), `PPR_SBM_OPE_ANC_DT`(서류제출 대상 발표), `PPR_ACP_ST_DT`·`PPR_ACP_CLSG_DT`(서류 접수), `PZWR_ANC_DT`(당첨자 발표), `CTRT_ST_DT`·`CTRT_ED_DT`(계약)
- `dsSbd`: 단지. `LCC_NT_NM`(단지명), `LGDN_ADR`(주소), `HSH_CNT`(세대수), `HTN_FMLA_DESC`(난방), `DDO_AR`(전용면적 범위), `MVIN_XPC_YM`(입주예정)
- `dsAhflInfo`: **첨부 공고문 (PDF·HWP 다운로드 URL)**. 자격 조건 추출의 입력으로 쓴다.
- `dsCtrtPlc`: 접수·계약 장소, 전화, 업무 시간
- `dsEtcInfo`: 기타 내용, 정정 사유(`CRC_RSN`)

### LH 공급정보 ✅ (`https://apis.data.go.kr/B552555/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`, 요청 파라미터는 상세와 같음)
- `dsList01`: 주택형별 행. `HTY_NNA`(주택형), `DDO_AR`(전용㎡), `SPL_AR`(공급㎡), `HSH_CNT`(세대수), `NOW_HSH_CNT`(금회 공급), `LS_GMY`(임대보증금), `RFE`(월임대료)
- **금액 필드에 `"공고문 참조"` 같은 문자열이 올 수 있다** → 숫자 파싱 실패를 "금액 미정(원문 참조)"으로 처리한다

### 결정 (2026-12-19)
- **SH·GH·서울 청년안심주택**: 기관 공식 게시판을 저빈도로 수집한다 (plan.md M2b). 수집 전 robots.txt·약관 검토와 사용자 승인이 필요하다. 수집률이 많이 낮으면 데이터 제공신청을 추가로 진행한다 ([data-offer-requests.md](data-offer-requests.md)).

### 추가 (2026-12-20, [coverage-audit.md](coverage-audit.md))
- **청약홈 APT 분양·무순위·임의공급 API**: 공공 사업주체·국민주택만 받는다 → GH·iH·지방공사 공공분양, LH 민간참여 단지 ([ingest.md](ingest.md) "청약홈 공공분양").
- **롯데 엘리스(elyes.co.kr)** 모집 게시판: 롯데캐슬 재임대·어바니엘 등 민간임대. robots.txt 전체 허용, 목록 JSON 제목과 상세 본문 이미지(OCR, 이미지·글자는 저장하지 않음).
- **광역 지방공사 임대 게시판 6곳**(대구·울산·대전·경북·경남·충남): 목록 제목·게시일·원문 링크만 하루 1번 ([ingest.md](ingest.md) "광역 지방공사 임대 게시판"). 부산은 식별 User-Agent에 403이라 제외.

## 6. 다음 확인 작업 (API 키 발급 후) — 1~3, 5 완료 (7절 참고). 4(코드표 정리)는 M2에서 진행

1. 마이홈 임대·분양 실제 응답 1페이지 샘플을 `fixtures/`에 저장한다 (개인정보 없음)
2. LH 목록 응답에 `PAN_ID`·`SPL_INF_TP_CD`·`CCR_CNNT_SYS_DS_CD`가 있는지 확인한다
3. LH 상세·공급정보 활용가이드 docx를 읽고 일정·주택형 필드를 확정한다
4. 마이홈 코드표 xlsx를 `docs/codes/`에 정리한다 (시도·시군구·공급유형·주택유형)
5. `suplyInsttNm` 값 분포를 보고 SH·GH 포함 여부를 판단한다

## 8. 청약홈 청약접수 경쟁률 (2026-12-21 사용자 승인으로 추가)

- 데이터: 한국부동산원_청약홈 청약접수 경쟁률 및 특별공급 신청현황 조회 서비스 ([data.go.kr 15098905](https://www.data.go.kr/data/15098905/openapi.do)), `api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/…`
- 이용허락범위 **제한 없음**, 무료, 실시간. 접수 건수는 은행 전산 사정으로 나중에 조금 바뀔 수 있다(기관 안내) → 마감 45일 안에 한 번 더 받는다
- 오퍼레이션 8개: APT(`getAPTLttotPblancCmpet` 순위·거주지역별), 오피스텔·도시형·민간임대(`getUrbtyOfctlLttotPblancCmpet`), 공공지원민간임대(`getPblPvtRentLttotPblancCmpet` 일반·청년·신혼부부·고령자별 배정 세대), 취소후재공급, 잔여세대, APT 당첨가점(`getAptLttotPblancScore` 최저·평균·최고), 임의공급, APT 특별공급 신청현황. 조건 `cond[HOUSE_MANAGE_NO::EQ]`·`cond[PBLANC_NO::EQ]`
- 응답 칸 이름은 포털 Swagger 모델에서 확인. **실제 응답은 아직 못 봤다**: 지금 인증키가 이 데이터에 등록되지 않아 `-4 등록되지 않은 인증키` → 공공데이터포털에서 이 데이터 활용신청 필요(사용자). 등록되면 같은 키로 된다
- 쓰는 곳: `ingest-pdf`가 접수 끝난 청약홈 공고마다 1회 호출(`competition.ts`) → `notice_competition` → `notice_past_results` → 상세 "지난 회차 경쟁률"
- 청약홈에 없는 것: LH 매입임대는 공고 상세의 신청 현황 표, SH는 접수 결과 게시물에서 숫자만 옮긴다 ([win-odds.md](win-odds.md)). LH 건설임대·GH·지방공사는 아직 자료가 없다

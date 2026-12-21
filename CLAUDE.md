# 프로젝트 규칙

## 제품 핵심 원칙 (모든 작업의 기준)

1. **공고 데이터를 최대한 뽑아서 계산해 준다.** API·게시판·상세·첨부(PDF·이미지)까지 읽어 일자(접수·발표·계약), 금액(보증금·월세·분양가), 위치(시군구·좌표), 신청 가능 여부(자격), 당첨 가능성을 채우고 사용자 조건으로 계산해 보여 준다. 빈 칸은 "공고문 확인"으로 두되, 채울 수 있는 방법이 있으면 채운다.
2. **놓치는 공고가 없어야 한다.** 지금 수집하는 곳(LH·마이홈·청약홈·GH·SH·iH·청년안심주택·지방공사·엘리스 등) 밖의 공고 출처도 매일 확인해서 새 기관·게시판을 찾아 수집 목록에 올린다. 새 출처를 실제로 수집하기 전에는 robots.txt·약관 검토와 사용자 승인을 거친다.

작업을 고를 때와 끝낼 때 이 두 가지에 얼마나 가까워졌는지로 판단한다. 채움률은 `docs/coverage-audit.md`, 계획은 `docs/plan.md`.

## 디자인 (최우선)

- 모든 UI 작업은 [DESIGN.md](DESIGN.md)를 따른다. 토큰만 쓰고 색·간격·폰트 크기는 하드코딩하지 않는다.
- **공공기관처럼 보이는 디자인 금지.** 최신 트렌드 + iOS 네이티브 느낌. 주 사용자는 청년이다. 디자인이 핵심 경쟁력이다.
- 화면·모션 작업에는 emilkowalski 스킬(`emil-design-eng`, `animate-expo`, `apple-design`, `mobile-native`, `review-animations`)을 쓴다.
- 화면 하나를 끝낼 때마다 DESIGN.md 7절 게이트를 통과해야 한다.

## 문서

- 계획과 체크리스트: [docs/plan.md](docs/plan.md)
- 데이터 소스: [docs/data-sources.md](docs/data-sources.md)
- 벤치마크: [docs/benchmark.md](docs/benchmark.md)
- 수집 파이프라인 운영: [docs/ingest.md](docs/ingest.md)

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

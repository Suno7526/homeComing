# 프로젝트 규칙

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

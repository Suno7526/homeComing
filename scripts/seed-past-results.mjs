// data/competition/*.tsv (기관이 올린 접수 결과표에서 옮긴 숫자) → 합계 검산 후 SQL.
// 사용: node scripts/seed-past-results.mjs > supabase/migrations/<새 번호>_past_results_sh_<회차>.sql
import { readFileSync } from 'node:fs';

// 새 회차는 여기에 한 줄 더하고, 새 마이그레이션으로 만든다 (이미 있는 회차는 다시 넣지 않는다)
const ROUNDS = [
  { file: 'sh-happy-2026-2', seq: 310343, title: '2026년 2차 행복주택', program: '행복주택', date: '2026-09-16', total: [1484, 62635], cols: ['sigungu', 'complex', 'area', 'target', 'ps', 'pr', 'gs', 'gr', 'rate'], tolerance: 0.06 },
  { file: 'sh-miri-8', seq: 310081, title: '제8차 장기전세주택2(미리내집)', program: '미리내집', date: '2026-09-09', total: [496, 22883], cols: ['complex', 'area', 'gs', 'gr', 'rate'], target: '신혼부부', tolerance: 0.56 },
  { file: 'sh-jeonse-51', seq: 310364, title: '제51차 장기전세주택', program: '장기전세', date: '2026-09-16', total: [1381, 20748], cols: ['complex', 'area', 'target', 'gs', 'gr', 'rate'], tolerance: 0.06 },
];

const q = (v) => (v === undefined || v === null || v === '' ? 'null' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`);
const out = ['-- scripts/seed-past-results.mjs가 만든 파일. SH 게시판 접수 결과표의 숫자 (합계·경쟁률 검산 완료)'];
for (const r of ROUNDS) {
  const rows = readFileSync(new URL(`../data/competition/${r.file}.tsv`, import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const cells = l.split('\t');
      if (cells.length !== r.cols.length) throw new Error(`${r.file}: 칸 수가 다르다: ${l}`);
      const o = Object.fromEntries(r.cols.map((c, i) => [c, cells[i]]));
      const supply = Number(o.ps ?? 0) + Number(o.gs);
      const requests = Number(o.pr ?? 0) + Number(o.gr);
      if (!(supply > 0) || Math.abs(requests / supply - Number(o.rate)) > r.tolerance) throw new Error(`${r.file}: 경쟁률이 안 맞는다: ${l}`);
      const split = Number(o.ps) > 0;
      return [o.complex, o.sigungu, Number(o.area), o.target ?? r.target, supply, requests, split ? Number(o.ps) : null, split ? Number(o.pr) : null];
    });
  const sum = (i) => rows.reduce((a, x) => a + x[i], 0);
  if (sum(4) !== r.total[0] || sum(5) !== r.total[1]) throw new Error(`${r.file}: 합계가 안 맞는다 ${sum(4)} ${sum(5)}`);
  out.push(
    `with r as (
  insert into public.past_rounds (source, round_key, title, program, sido, result_date, source_url)
  values ('sh', ${q(String(r.seq))}, ${q(r.title)}, ${q(r.program)}, '서울특별시', ${q(r.date)}, 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=${r.seq}')
  on conflict (source, round_key) do nothing
  returning id
)
insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, priority_supply, priority_requests)
select r.id, v.* from r cross join (values
${rows.map((x, i) => `  (${x.map((v, j) => (i === 0 && v === null ? (j === 1 ? 'null::text' : 'null::integer') : q(v))).join(', ')})`).join(',\n')}
) v;`,
  );
}
process.stdout.write(`${out.join('\n\n')}\n`);

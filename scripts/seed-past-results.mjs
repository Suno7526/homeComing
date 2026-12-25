// data/competition/*.tsv (기관이 올린 접수 결과표에서 옮긴 숫자) → 합계 검산 후 SQL.
// 사용: node scripts/seed-past-results.mjs <회차 파일 이름…> > supabase/migrations/<새 번호>_past_results_sh_<회차>.sql
import { readFileSync } from 'node:fs';

// 새 회차는 여기에 한 줄 더하고, 그 파일 이름만 주어 새 마이그레이션으로 만든다 (이미 있는 회차는 다시 넣지 않는다)
const ROUNDS = [
  { file: 'sh-happy-2026-2', seq: 310343, title: '2026년 2차 행복주택', program: '행복주택', date: '2026-09-16', total: [1484, 62635], cols: ['sigungu', 'complex', 'area', 'target', 'ps', 'pr', 'gs', 'gr', 'rate'], tolerance: 0.06 },
  { file: 'sh-miri-8', seq: 310081, title: '제8차 장기전세주택2(미리내집)', program: '미리내집', date: '2026-09-09', total: [496, 22883], cols: ['complex', 'area', 'gs', 'gr', 'rate'], target: '신혼부부', tolerance: 0.56 },
  { file: 'sh-jeonse-51', seq: 310364, title: '제51차 장기전세주택', program: '장기전세', date: '2026-09-16', total: [1381, 20748], cols: ['complex', 'area', 'target', 'gs', 'gr', 'rate'], tolerance: 0.06 },
  { file: 'sh-happy-2026-1', seq: 305877, title: '2026년 1차 행복주택', program: '행복주택', date: '2026-06-22', total: [1884, 91772], cols: ['sigungu', 'complex', 'area', 'target', 'ps', 'pr', 'gs', 'gr', 'rate'], tolerance: 0.06 },
  { file: 'sh-youth-2026-1', seq: 307073, title: '2026년 1차 청년 매입임대주택', program: '매입임대 청년', date: '2026-07-15', total: [849, 69565], cols: ['sigungu', 'complex', 'area', 'gs', 'r1', 'r2', 'r3', 'gr', 'rate'], target: '청년', tolerance: 0.51 },
  { file: 'sh-happy-2025-1', seq: 288199, title: '2025년 1차 행복주택', program: '행복주택', date: '2025-05-13', total: [354, 23549], cols: ['sigungu', 'complex', 'area', 'target', 'ps', 'pr', 'gs', 'gr', 'rate'], tolerance: 0.06 },
  { file: 'sh-newlywed2-2025-2-1', seq: 299702, key: '299702-1', title: '2025년 제2-1차 미리내집(신혼·신생아 매입임대Ⅱ)', program: '매입임대 신혼Ⅱ', date: '2026-01-26', total: [333, 2324], cols: ['complex', 'gs', 'gr', 'rate'], target: '신혼부부', tolerance: 0.06 },
  { file: 'sh-newlywed2-2025-2-2', seq: 299702, key: '299702-2', title: '2025년 제2-2차 미리내집(신혼·신생아 매입임대Ⅱ)', program: '매입임대 신혼Ⅱ', date: '2026-01-26', total: [74, 1005], cols: ['sigungu', 'gs', 'gr', 'rate'], target: '신혼부부', tolerance: 0.06 },
].filter((r, _, all) => {
  const names = process.argv.slice(2);
  const unknown = names.filter((n) => !all.some((x) => x.file === n));
  if (unknown.length) throw new Error(`모르는 회차 ${unknown}`);
  return !names.length || names.includes(r.file);
});

const q = (v) => (v === undefined || v === null || v === '' ? 'null' : Array.isArray(v) ? `'{${v}}'::integer[]` : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`);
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
      const ranks = o.r1 === undefined ? null : [o.r1, o.r2, o.r3].map(Number);
      if (ranks && ranks[0] + ranks[1] + ranks[2] !== requests) throw new Error(`${r.file}: 순위별 합이 안 맞는다: ${l}`);
      const row = [o.complex || null, o.sigungu, Number(o.area) || null, o.target ?? r.target, supply, requests, split ? Number(o.ps) : null, split ? Number(o.pr) : null];
      return ranks ? [...row, ranks] : row;
    });
  const sum = (i) => rows.reduce((a, x) => a + x[i], 0);
  if (sum(4) !== r.total[0] || sum(5) !== r.total[1]) throw new Error(`${r.file}: 합계가 안 맞는다 ${sum(4)} ${sum(5)}`);
  out.push(
    `with r as (
  insert into public.past_rounds (source, round_key, title, program, sido, result_date, source_url)
  values ('sh', ${q(r.key ?? String(r.seq))}, ${q(r.title)}, ${q(r.program)}, '서울특별시', ${q(r.date)}, 'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?seq=${r.seq}')
  on conflict (source, round_key) do nothing
  returning id
)
insert into public.past_results (round_id, complex_name, sigungu, area, target, supply, requests, priority_supply, priority_requests${rows[0].length > 8 ? ', rank_requests' : ''})
select r.id, v.* from r cross join (values
${rows.map((x, i) => `  (${x.map((v, j) => (i === 0 && v === null ? (j < 2 ? 'null::text' : 'null::integer') : q(v))).join(', ')})`).join(',\n')}
) v;`,
  );
}
process.stdout.write(`${out.join('\n\n')}\n`);

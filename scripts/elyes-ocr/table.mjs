// 금액표 쪽 → 칸별로 여러 번 읽은 글자 → 단지·공급 대상별 줄 (sh-table.ts)
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { tableRows } from '../../supabase/functions/_shared/ingest/sh-table.ts';
import { tesseract } from './common.mjs';
import { cellImage, tableCells } from './grid.mjs';

const NAME_WIDTH = 60;
const NAME_READS = [['kor', 3], ['kor', 4], ['kor', 5], ['kor', 6], ['kor+eng', 5]];
const NUMBER_READS = [['eng', 4], ['eng', 5], ['eng', 6]];

/** 칸마다 프로그램을 새로 켜면 한 쪽에 1분이 걸린다. 칸 그림 목록을 한 번에 넘기고 쪽 나눔 글자로 가른다 */
async function readCells(grid, jobs, dir) {
  const groups = new Map();
  for (const j of jobs) groups.set(j.lang, [...(groups.get(j.lang) ?? []), j]);
  const workers = Math.min(8, availableParallelism());
  const batches = [...groups].flatMap(([lang, list]) => {
    const size = Math.max(1, Math.ceil(list.length / workers));
    return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => ({ lang, list: list.slice(i * size, (i + 1) * size) }));
  });
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < batches.length) {
      const id = next++;
      const { lang, list } = batches[id];
      const files = [];
      const kept = [];
      for (const [k, j] of list.entries()) {
        const image = await cellImage(grid, j.cell, j.scale);
        if (!image) continue;
        const file = `${id}-${k}.png`;
        await writeFile(join(dir, file), image);
        files.push(file);
        kept.push(j);
      }
      if (files.length === 0) continue;
      const index = `${id}.txt`;
      await writeFile(join(dir, index), files.join('\n'));
      const texts = (await tesseract(index, { lang, cwd: dir })).split('\f');
      if (texts.length < files.length) throw new Error(`칸 ${files.length}개 중 ${texts.length}개만 읽었다`);
      kept.forEach((j, k) => j.out.push(texts[k].trim()));
    }
  }));
}

/** 가로로 나란한 칸 묶음. 합쳐진 칸은 걸치는 줄마다 들어간다 */
function bands(cells) {
  const spans = [];
  for (const c of [...cells].sort((a, b) => a.b - a.t - (b.b - b.t))) {
    if (!spans.some((s) => Math.min(s.b, c.b) - Math.max(s.t, c.t) > 5)) spans.push({ t: c.t, b: c.b });
  }
  return spans.sort((a, b) => a.t - b.t).map((s) => { const y = (s.t + s.b) / 2; return cells.filter((c) => c.t < y && c.b > y).sort((a, b) => a.l - b.l); });
}

/** text: 이 쪽 전체를 읽은 글자. districts: 이 쪽의 세로 글씨 자치구 칸 [{top,bottom,gu}] (district.mjs) */
export async function readTable(bytes, text, districts = []) {
  const grid = await tableCells(bytes);
  const cells = grid.cells.filter((c) => c.b - c.t < 220);
  const lines = bands(cells).filter((l) => l.length >= 8);
  if (lines.length === 0) return [];
  const used = new Set(lines.flat());
  for (const c of used) c.reads = [];
  const dir = await mkdtemp(join(tmpdir(), 'sh-table-'));
  const plan = (c, plans) => plans.map(([lang, scale]) => ({ cell: c, lang, scale, out: c.reads }));
  try {
    await readCells(grid, [...used].flatMap((c) => plan(c, [['kor+eng', 4]])), dir);
    // 숫자 칸과 글자 칸을 나눠 다시 읽는다. 세대수(한두 자리)는 쓰지 않는다
    await readCells(grid, [...used].flatMap((c) => {
      const digits = (c.reads[0] ?? '').replace(/\D/g, '').length;
      const korean = /[가-힣]/.test(c.reads[0] ?? '');
      if (c.r - c.l >= NAME_WIDTH && (korean || digits < 4)) return plan(c, NAME_READS);
      if (digits >= 3 && !korean) return plan(c, NUMBER_READS);
      return c.r - c.l < NAME_WIDTH && !korean ? plan(c, [['kor', 5]]) : [];
    }), dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const gu = (line) => { const y = (Math.max(...line.map((c) => c.t)) + Math.min(...line.map((c) => c.b))) / 2; return districts.find((d) => d.top <= y && d.bottom >= y)?.gu ?? null; };
  return tableRows(lines.map((l) => ({ gu: gu(l), cells: l.filter((c) => c.r - c.l > 13).map((c) => c.reads) })), text);
}

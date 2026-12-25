// 금액표 첫 칸에 세로로 적힌 자치구(강/남/구)를 읽는다. 글자를 하나씩 떼어 가로로 이어 붙인 뒤 OCR하고, 자치구 이름과 맞춘다.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { matchGu } from '../../supabase/functions/_shared/ingest/sh-ocr.ts';
import { tesseract } from './common.mjs';

const DARK = 200;
/** 원본 기준(px): 세로줄로 볼 길이, 자치구 칸 너비, 칸 높이, 글자 사이로 볼 빈 줄 */
const MIN_RULE = 200;
const COL = [12, 45];
const MIN_CELL = 22;
const SCALE = 6;

/** 표 맨 왼쪽 칸들의 그림 속 위치. 세로 글씨 칸이 없는 표면 빈 배열 */
export function firstColumnCells(px, w, h) {
  const dark = (x, y) => px[y * w + x] < DARK;
  const rules = [];
  for (let x = 0; x < w / 2 && rules.length < 4; x++) {
    let best = null;
    for (let y = 0; y < h; ) {
      if (!dark(x, y)) { y++; continue; }
      let e = y;
      while (e < h && dark(x, e)) e++;
      if (!best || e - y > best.bottom - best.top) best = { top: y, bottom: e };
      y = e;
    }
    if (best && best.bottom - best.top >= MIN_RULE && x - (rules.at(-1)?.x ?? -9) > 2) rules.push({ x, ...best });
  }
  const [a, b] = rules;
  if (!a || !b || b.x - a.x < COL[0] || b.x - a.x > COL[1]) return [];
  const cells = [];
  let start = null;
  for (let y = a.top; y <= a.bottom && y < h; y++) {
    let n = 0;
    for (let x = a.x + 1; x < b.x; x++) if (dark(x, y)) n++;
    if (n < (b.x - a.x - 1) * 0.95) continue;
    if (start !== null && y - start > MIN_CELL) cells.push({ left: a.x + 2, right: b.x - 1, top: start + 2, bottom: y - 1 });
    start = y;
  }
  return cells;
}

/** 칸 안의 글자들을 위에서 아래로 나눈다 */
function glyphs(px, w, c) {
  const rows = [];
  for (let y = c.top; y < c.bottom; y++) {
    let ink = false;
    for (let x = c.left; x < c.right; x++) if (px[y * w + x] < 170) ink = true;
    if (ink && rows.at(-1)?.bottom === y) rows.at(-1).bottom = y + 1;
    else if (ink) rows.push({ top: y, bottom: y + 1 });
  }
  // 받침이 떨어진 글자(강, 광)는 한 글자 높이 안에서 합친다
  const size = c.right - c.left;
  const out = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && r.bottom - last.top <= Math.min(size, 14)) last.bottom = r.bottom;
    else out.push({ ...r });
  }
  return out;
}

/** 이 쪽의 자치구들. 하나라도 못 알아보면 complete가 false다 */
export async function readDistricts(bytes, png) {
  const { data, info } = await sharp(bytes).flatten({ background: '#fff' }).grayscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const found = [];
  let complete = true;
  for (const c of firstColumnCells(data, w, h)) {
    const g = glyphs(data, w, c);
    if (g.length === 0) continue;
    const width = c.right - c.left;
    const pad = 3;
    const parts = await Promise.all(g.map(async (r, i) => ({ input: await sharp(data, { raw: { width: w, height: h, channels: 1 } }).extract({ left: c.left, top: r.top, width, height: r.bottom - r.top }).png().toBuffer(), left: pad + i * (width - 2), top: pad })));
    const strip = await sharp({ create: { width: pad * 2 + g.length * width, height: 20 + pad * 2, channels: 3, background: '#fff' } }).composite(parts).png().toBuffer();
    await writeFile(png, await sharp(strip).resize({ width: (pad * 2 + g.length * width) * SCALE, kernel: 'cubic' }).grayscale().png().toBuffer());
    const text = (await tesseract(png, { psm: '7' })).replace(/[^가-힣]/g, '');
    if (process.env.OCR_DEBUG) console.log(c.top, g.length, text, matchGu(text));
    if (/^자?치구?$/.test(text)) continue;
    const gu = matchGu(text);
    if (gu) found.push(gu);
    else complete = false;
  }
  return { found: [...new Set(found)], complete };
}

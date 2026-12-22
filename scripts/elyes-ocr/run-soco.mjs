// 청년안심주택 공고문 중 임대조건 표가 그림이라 글자로 못 읽은 것 → 쪽을 그림으로 만들어 OCR → 보증금·월세를 DB에 넣는다.
// GitHub Actions(.github/workflows/elyes-ocr.yml)가 돌린다. 로컬 실행: docs/ingest.md "그림 표 OCR".
//
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (필수), SOCO_OCR_LIMIT(기본 3), TESSERACT(기본 tesseract), TESSDATA_PREFIX(선택)
// 받는 곳: soco.seoul.go.kr 공고문 첨부만 (ingest-pdf가 받는 것과 같은 주소). 파일·그림·글자는 저장하지 않는다.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { GAP_MS, rpc, run, sleep, tesseract, UA } from './common.mjs';
import { prepareForOcr } from './image.mjs';
import { openPdf } from './pdf.mjs';
import { readRents } from './rent.mjs';

const MAX_PDF_BYTES = 20_000_000;
const MAX_PAGES = 12;

async function getPdf(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== 'soco.seoul.go.kr') throw new Error(`허용하지 않은 주소 ${u.hostname}`);
  await sleep(GAP_MS);
  const res = await fetch(u, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`첨부 ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_PDF_BYTES) throw new Error('첨부가 너무 크다');
  if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF가 아니다');
  return buf;
}

/** 두 쪽을 나란히 모아 찍은 가로 쪽은 반으로 나눈다 (줄이 옆 쪽과 섞이지 않게) */
async function halves(png) {
  const { width, height } = await sharp(png).metadata();
  if (width <= height) return [png];
  const half = Math.floor(width / 2);
  return Promise.all([0, width - half].map((left) => sharp(png).extract({ left, top: 0, width: half, height }).png().toBuffer()));
}

async function ocrNotice(cand, dir) {
  const pdf = await openPdf(await getPdf(cand.file_url));
  const rows = [];
  for (let n = 1; n <= Math.min(pdf.count, MAX_PAGES); n++) {
    const text = (await pdf.text(n)).replace(/\s+/g, '');
    // 글자가 있는 쪽은 임대조건 표가 있을 만한 곳만, 글자가 없는 쪽은 모두
    if (text.length > 100 && !/공급현황|임대조건|임대료|임대보증금/.test(text)) continue;
    for (const part of await halves(await pdf.png(n))) {
      const png = join(dir, 'page.png');
      await writeFile(png, await prepareForOcr(part, { scale: 2 }));
      rows.push(...(await readRents(part, await tesseract(png), png, [1, 1.5])));
      await rm(png, { force: true });
    }
  }
  return rows.filter((r, i) => rows.findIndex((x) => x.deposit === r.deposit && x.rent === r.rent && x.name === r.name) === i).slice(0, 60);
}

run('soco_ocr', async () => {
  const limit = Math.min(10, Math.max(1, Number(process.env.SOCO_OCR_LIMIT) || 3));
  const cands = await rpc('ingest_table_ocr_candidates', { p_limit: limit });
  const stats = { candidates: cands.length, set: 0, empty: 0, failed: 0 };
  const dir = await mkdtemp(join(tmpdir(), 'soco-ocr-'));
  try {
    for (const cand of cands) {
      const base = { source: cand.source, source_notice_id: cand.source_notice_id, file_url: cand.file_url };
      try {
        const rows = await ocrNotice(cand, dir);
        const res = await rpc('ingest_set_table_ocr', { p: { ...base, ok: true, rows } });
        if (res === 'set') stats.set++;
        else stats.empty++;
        console.log(JSON.stringify({ event: 'soco_ocr_notice', id: cand.source_notice_id, result: res, rows: rows.length }));
      } catch (e) {
        stats.failed++;
        console.log(JSON.stringify({ event: 'soco_ocr_failed', id: cand.source_notice_id, message: String(e?.message ?? e) }));
        await rpc('ingest_set_table_ocr', { p: { ...base, ok: false } }).catch(() => {});
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ event: 'soco_ocr_done', ...stats }));
  return stats.candidates > 0 && stats.failed === stats.candidates ? 1 : 0;
});

// SH 공고문(글자 없는 그림 PDF) OCR → 전세금·보증금·월세, 단지 자치구, 소득 기준을 DB에 넣는다.
// GitHub Actions(.github/workflows/elyes-ocr.yml)가 엘리스 OCR 다음에 돌린다. 로컬 실행: docs/ingest.md "SH 공고문 OCR".
//
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (필수), SH_OCR_LIMIT(기본 2), TESSERACT(기본 tesseract), TESSDATA_PREFIX(선택)
// 받는 곳: SH 누리집의 공고문 미리보기(htmlConverter.do)와 그 쪽 그림만. robots.txt가 막은 /upload·/gcms는 받지 않는다. 요청 사이 2초.
// 그림과 OCR 글자는 저장하지 않는다 (임시 파일은 읽자마자 지운다).
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { districtsFromPages, isListPage, isLocationPage, pricesInAppendix, shOcrAmounts, shOcrAreas, shOcrIncome } from '../../supabase/functions/_shared/ingest/sh-ocr.ts';
import { noticeTable, tableAmounts } from '../../supabase/functions/_shared/ingest/sh-table.ts';
import { GAP_MS, rpc, run, sleep, tesseract, UA } from './common.mjs';
import { readDistricts } from './district.mjs';
import { prepareForOcr } from './image.mjs';
import { readRents } from './rent.mjs';
import { readTable } from './table.mjs';

const HOST = 'www.i-sh.co.kr';
const MAX_IMAGE_BYTES = 10_000_000;
/** 임대조건·자격은 앞쪽에 있다. 뒤쪽은 단지 위치 표를 찾을 때만 읽는다 */
const FRONT_PAGES = 24;
const MAX_PAGES = 70;

/** 허용한 호스트·경로만. 자동 이동은 따라가지 않는다 */
async function get(url) {
  const u = new URL(url);
  const path = u.pathname.replace(/\/{2,}/g, '/');
  if (u.protocol !== 'https:' || u.hostname !== HOST || !/^\/main\/(com\/util\/htmlConverter\.do$|upload\/bbs\/)/.test(path)) throw new Error(`허용하지 않은 주소 ${u.hostname}${path}`);
  await sleep(GAP_MS);
  return fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual' });
}

/** 미리보기 주소 → 쪽 그림 주소와 쪽수 */
async function openPreview(fileUrl) {
  const res = await get(fileUrl);
  const location = res.headers.get('location');
  if (!location) throw new Error(`미리보기 ${res.status}`);
  const view = new URL(location, fileUrl);
  const fn = view.searchParams.get('fn');
  const rs = view.searchParams.get('rs');
  if (!fn || !rs) throw new Error('미리보기 주소를 모른다');
  const base = new URL(`${rs.replace(/\/?$/, '/')}${encodeURIComponent(fn)}`, `https://${HOST}`).href;
  const xml = await get(`${base}.xml`);
  if (!xml.ok) throw new Error(`쪽수 ${xml.status}`);
  const count = Number(/<pdf_cnt>\s*(\d+)/.exec(await xml.text())?.[1]);
  if (!count) throw new Error('쪽수를 모른다');
  return { base, count };
}

async function pageImage(base, n) {
  const res = await get(`${base}.files/${n}.png`);
  if (!res.ok) throw new Error(`${n}쪽 ${res.status}`);
  if (!/^image\//.test(res.headers.get('content-type') ?? '')) throw new Error(`${n}쪽이 그림이 아니다`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) throw new Error('그림이 너무 크다');
  return buf;
}

const showsArea = (page) => isLocationPage(page) || isListPage(page);

async function ocrNotice(cand, dir) {
  const { base, count } = await openPreview(cand.file_url);
  const pages = [];
  const rents = [];
  const districts = [];
  const tables = [];
  const rentPages = [];
  let lastRent = 0;
  let located = false;
  for (let n = 1; n <= Math.min(count, MAX_PAGES); n++) {
    if (n > FRONT_PAGES) {
      const priced = shOcrAmounts(pages, rents).length > 0;
      // 금액표가 이어지는 중이거나, 금액이 뒤쪽 별표에 있다고 하면 더 읽는다
      // (앞쪽 표에서 읽었어도, 전환 금액까지 있어 검산이 되는 별표를 마저 읽는다)
      const wantPrice = (priced && lastRent === n - 1) || (lastRent <= FRONT_PAGES && pricesInAppendix(pages));
      // 자치구를 이미 알거나 단지 위치 표가 끝났으면 뒤쪽은 받지 않는다
      const wantArea = priced && !cand.region_sigungu && districtsFromPages(districts).length === 0 && !(located && !showsArea(pages.at(-1)));
      if (!wantPrice && !wantArea) break;
    }
    const png = join(dir, 'page.png');
    const image = await pageImage(base, n);
    await writeFile(png, await prepareForOcr(image, { scale: 4 }));
    pages.push(await tesseract(png));
    const found = await readRents(image, pages.at(-1), png);
    if (found.length > 0) lastRent = n;
    rents.push(...found);
    const gu = await readDistricts(image, png);
    districts.push(gu);
    if (found.length > 0) {
      rentPages.push(n);
      tables.push({ page: n, rows: await readTable(image, pages.at(-1), gu.cells) });
    }
    await rm(png, { force: true });
    if (showsArea(pages.at(-1))) located = true;
  }
  const listed = shOcrAreas(pages);
  const areas = listed.length > 0 ? listed : districtsFromPages(districts);
  // 칸별로 읽어 모든 줄이 검산되면 단지별로, 아니면 가장 낮은·높은 조건만
  const rows = tableAmounts(noticeTable(tables, rentPages)) ?? shOcrAmounts(pages, rents);
  return { pages: pages.length, rows, areas: cand.region_sigungu ? [] : areas, income: shOcrIncome(pages) };
}

async function main() {
  const limit = Math.min(10, Math.max(1, Number(process.env.SH_OCR_LIMIT) || 2));
  const cands = await rpc('ingest_sh_ocr_candidates', { p_limit: limit });
  const stats = { candidates: cands.length, set: 0, empty: 0, failed: 0 };
  const dir = await mkdtemp(join(tmpdir(), 'sh-ocr-'));
  try {
    for (const cand of cands) {
      const base = { source_notice_id: cand.source_notice_id, file_url: cand.file_url };
      try {
        const r = await ocrNotice(cand, dir);
        const res = await rpc('ingest_set_sh_ocr', { p: { ...base, ok: true, rows: r.rows, areas: r.areas, income_limit_pct: r.income } });
        if (res === 'set') stats.set++;
        else stats.empty++;
        console.log(JSON.stringify({ event: 'sh_ocr_notice', id: cand.source_notice_id, result: res, pages: r.pages, rows: r.rows.length, areas: r.areas.length, income: r.income }));
      } catch (e) {
        stats.failed++;
        console.log(JSON.stringify({ event: 'sh_ocr_failed', id: cand.source_notice_id, message: String(e?.message ?? e) }));
        await rpc('ingest_set_sh_ocr', { p: { ...base, ok: false } }).catch(() => {});
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ event: 'sh_ocr_done', ...stats }));
  return stats.candidates > 0 && stats.failed === stats.candidates ? 1 : 0;
}

run('sh_ocr', main);

// 롯데 엘리스 공고 이미지 OCR → 주택형별 보증금·월세·세대수, 신청기간, 당첨자 발표를 DB에 넣는다.
// GitHub Actions(.github/workflows/elyes-ocr.yml)가 6시간마다 돌린다. 로컬 실행: docs/ingest.md "롯데 엘리스 OCR".
//
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (필수), OCR_LIMIT(기본 5), TESSERACT(기본 tesseract), TESSDATA_PREFIX(선택)
// 받는 곳: www.elyes.co.kr 상세 페이지와 그 안의 /getFile/ 이미지만 (robots.txt Allow: /). 요청 사이 2초.
// 이미지와 OCR 글자는 저장하지 않는다 (임시 파일은 끝나면 지운다). 읽은 값만 ingest_set_elyes_ocr로 저장한다.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { elyesImagePaths, parseElyesOcr, parseOcrTsv } from '../../supabase/functions/_shared/ingest/elyes-ocr.ts';
import { GAP_MS, rpc, run, sleep, tesseract, UA } from './common.mjs';
import { prepareForOcr } from './image.mjs';

const HOST = 'www.elyes.co.kr';
const MAX_IMAGE_BYTES = 10_000_000;
const MAX_IMAGES = 3;

/** 허용한 호스트의 https 주소만 */
function allowed(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== HOST) throw new Error(`허용하지 않은 주소 ${u.hostname}`);
  return u;
}

async function getText(url) {
  const res = await fetch(allowed(url), { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`상세 ${res.status}`);
  return res.text();
}

async function getImage(url) {
  const res = await fetch(allowed(url), { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`이미지 ${res.status}`);
  if (!/^image\//.test(res.headers.get('content-type') ?? '')) throw new Error('이미지가 아니다');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) throw new Error('이미지가 너무 크다');
  return buf;
}

/** 상세 HTML의 본문 이미지 (/getFile/ 서명 주소, 곧 만료되므로 바로 받는다). 없으면 오류 → 실패로 적고 3일 뒤 다시 읽는다 */
function imageUrls(html) {
  try {
    return elyesImagePaths(html).slice(0, MAX_IMAGES).map((path) => `https://${HOST}${path}`);
  } catch (e) {
    // 점검·차단 안내 화면인지 알 수 있게 받은 화면의 제목과 크기를 붙인다
    const title = /<title>([^<]*)/i.exec(html)?.[1]?.trim() ?? '';
    throw new Error(`${e.message} (제목 "${title}", ${html.length}자)`);
  }
}

/** 이미지를 차례로 읽어 주택형 표·신청기간·발표를 모두 얻으면 멈춘다 (보통 첫 장) */
async function ocrNotice(cand, dir) {
  const urls = imageUrls(await getText(cand.detail_url));
  let units = [];
  let period = null;
  let winnerAt = null;
  for (const [i, url] of urls.entries()) {
    await sleep(GAP_MS);
    const png = join(dir, `${i}.png`);
    await writeFile(png, await prepareForOcr(await getImage(url)));
    const r = parseElyesOcr(await tesseract(png), cand.announce_date, parseOcrTsv(await tesseract(png, { tsv: true })));
    await rm(png, { force: true });
    if (!units.length && r.units.length) units = r.units;
    if (!period && r.startsAt) period = { startsAt: r.startsAt, endsAt: r.endsAt };
    if (!winnerAt) winnerAt = r.winnerAt;
    if (units.length && period && winnerAt) break;
  }
  return { units, startsAt: period?.startsAt ?? null, endsAt: period?.endsAt ?? null, winnerAt };
}

async function main() {
  const limit = Math.min(20, Math.max(1, Number(process.env.OCR_LIMIT) || 5));
  const cands = await rpc('ingest_elyes_ocr_candidates', { p_limit: limit });
  const stats = { candidates: cands.length, set: 0, empty: 0, failed: 0, units: 0, periods: 0, winners: 0 };
  const dir = await mkdtemp(join(tmpdir(), 'elyes-ocr-'));
  try {
    for (const cand of cands) {
      try {
        await sleep(GAP_MS);
        const r = await ocrNotice(cand, dir);
        const res = await rpc('ingest_set_elyes_ocr', {
          p: {
            source_notice_id: cand.source_notice_id,
            url: cand.detail_url,
            ok: true,
            starts_at: r.startsAt,
            ends_at: r.endsAt,
            winner_at: r.winnerAt,
            units: r.units.map((u) => ({ name: u.name, deposit: u.deposit, rent_min: u.rentMin, rent_max: u.rentMax, households: u.households })),
          },
        });
        if (res === 'set') stats.set++;
        else stats.empty++;
        stats.units += r.units.length;
        if (r.startsAt) stats.periods++;
        if (r.winnerAt) stats.winners++;
        console.log(JSON.stringify({ event: 'elyes_ocr_notice', id: cand.source_notice_id, result: res, units: r.units.length, period: !!r.startsAt, winner: !!r.winnerAt }));
      } catch (e) {
        stats.failed++;
        const message = [e?.message ?? e, e?.cause?.code].filter(Boolean).join(' ');
        console.log(JSON.stringify({ event: 'elyes_ocr_failed', id: cand.source_notice_id, message }));
        // 로그는 로그인해야 보여서, 이유를 실행 화면의 경고로도 남긴다
        if (process.env.GITHUB_ACTIONS) console.log(`::warning title=elyes_ocr ${cand.source_notice_id}::${message.replace(/\s+/g, ' ').slice(0, 300)}`);
        await rpc('ingest_set_elyes_ocr', { p: { source_notice_id: cand.source_notice_id, url: cand.detail_url, ok: false } }).catch(() => {});
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ event: 'elyes_ocr_done', ...stats }));
  // 전부 실패하면 Actions에서 빨갛게 보이도록
  return stats.candidates > 0 && stats.failed === stats.candidates ? 1 : 0;
}

run('elyes_ocr', main);

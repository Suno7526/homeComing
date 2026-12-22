// 롯데 엘리스 공고 이미지 OCR → 주택형별 보증금·월세·세대수, 신청기간, 당첨자 발표를 DB에 넣는다.
// GitHub Actions(.github/workflows/elyes-ocr.yml)가 6시간마다 돌린다. 로컬 실행: docs/ingest.md "롯데 엘리스 OCR".
//
// 환경 변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (필수), OCR_LIMIT(기본 5), TESSERACT(기본 tesseract), TESSDATA_PREFIX(선택)
// 받는 곳: www.elyes.co.kr 상세 페이지와 그 안의 /getFile/ 이미지만 (robots.txt Allow: /). 요청 사이 2초.
// 이미지와 OCR 글자는 저장하지 않는다 (임시 파일은 끝나면 지운다). 읽은 값만 ingest_set_elyes_ocr로 저장한다.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseElyesOcr, parseOcrTsv } from '../../supabase/functions/_shared/ingest/elyes-ocr.ts';
import { prepareForOcr } from './image.mjs';

const UA = 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)';
const HOST = 'www.elyes.co.kr';
const MAX_IMAGE_BYTES = 10_000_000;
const MAX_IMAGES = 3;
const GAP_MS = 2000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpc(name, body) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name} ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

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

/** 상세 HTML의 본문 이미지 (/getFile/ 서명 주소, 곧 만료되므로 바로 받는다) */
function imageUrls(html) {
  return [...html.matchAll(/<img[^>]*src="(\/getFile\/[^"]+)"/g)].map((m) => `https://${HOST}${m[1].replace(/&amp;/g, '&')}`).slice(0, MAX_IMAGES);
}

/** 줄 단위(psm 6) 글자, 또는 tsv면 흩어진 낱말(psm 11)의 좌표 */
function tesseract(png, { tsv = false } = {}) {
  const mode = tsv ? ['--psm', '11', '-c', 'tessedit_create_tsv=1'] : ['--psm', '6'];
  return new Promise((resolve, reject) => {
    const p = spawn(process.env.TESSERACT || 'tesseract', [png, 'stdout', '-l', 'kor+eng', ...mode], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let errText = '';
    p.stdout.on('data', (c) => (out += c));
    p.stderr.on('data', (c) => (errText += c));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`tesseract ${code} ${errText.slice(0, 200)}`))));
  });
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
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log(JSON.stringify({ event: 'elyes_ocr_skipped', reason: 'SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 없음' }));
    return 0;
  }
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
        console.log(JSON.stringify({ event: 'elyes_ocr_failed', id: cand.source_notice_id, message: String(e?.message ?? e) }));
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

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);

// OCR 스크립트 셋(run.mjs 엘리스, run-sh.mjs SH, run-soco.mjs 청년안심주택)이 같이 쓰는 것
import { spawn } from 'node:child_process';

export const UA = 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)';
/** 같은 누리집에 보내는 요청 사이 */
export const GAP_MS = 2000;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function rpc(name, body) {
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

/** 줄 단위(psm 6) 글자, 또는 tsv면 흩어진 낱말(psm 11)의 좌표 */
export function tesseract(png, { tsv = false, psm = '6', lang = 'kor+eng', cwd } = {}) {
  const mode = tsv ? ['--psm', '11', '-c', 'tessedit_create_tsv=1'] : ['--psm', psm];
  return new Promise((resolve, reject) => {
    const p = spawn(process.env.TESSERACT || 'tesseract', [png, 'stdout', '-l', lang, ...mode], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    let errText = '';
    p.stdout.on('data', (c) => out.push(c));
    p.stderr.on('data', (c) => (errText += c));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out).toString('utf8')) : reject(new Error(`tesseract ${code} ${errText.slice(0, 200)}`))));
  });
}

/** 스크립트를 돌리고 종료 코드를 낸다. 키가 없으면 아무것도 하지 않는다 */
export function run(name, main) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log(JSON.stringify({ event: `${name}_skipped`, reason: 'SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 없음' }));
    // 건너뛴 것이 성공으로만 보이지 않게 Actions 화면에 경고를 남긴다
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=${name}::저장소 Secrets가 없어 건너뛰었습니다. 금액이 비어 있게 됩니다.`);
    return;
  }
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}

// 운영 프로젝트(supabase link로 연결된 곳)에 키를 넣는다. 사용자가 직접 실행한다. 값은 화면에 찍지 않는다.
//   node scripts/prod-secrets.mjs            키 등록
//   node scripts/prod-secrets.mjs --check    무엇을 넣을지 이름만 확인
// 1) .env의 수집용 키 3개만 → Edge Function secrets
// 2) 자동 수집(pg_cron)이 함수를 부를 주소와 서버 키 → DB Vault (docs/ingest.md 배포 4번)
//    새 프로젝트의 함수는 SUPABASE_SERVICE_ROLE_KEY로 새 형식 키(sb_secret_…)를 받는다. 함수가 받는 키와 지문이 같은 키만 넣는다.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NAMES = ['DATA_GO_KR_KEY', 'JUSO_SEARCH_KEY', 'JUSO_COORD_KEY'];
const check = process.argv.includes('--check');
const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
if (!/^[a-z]{20}$/.test(ref)) throw new Error('연결된 프로젝트를 찾지 못했어요. npx supabase link 먼저 실행해 주세요');

const lines = readFileSync('.env', 'utf8')
  .split(/\r?\n/)
  .filter((l) => NAMES.some((n) => l.startsWith(`${n}=`) && l.length > n.length + 1));
const missing = NAMES.filter((n) => !lines.some((l) => l.startsWith(`${n}=`)));
console.log(`대상 프로젝트: ${ref}`);
console.log(`넣을 키: ${NAMES.filter((n) => !missing.includes(n)).join(', ')}${missing.length ? ` / .env에 없는 키: ${missing.join(', ')}` : ''}`);
if (missing.includes('DATA_GO_KR_KEY')) throw new Error('.env에 DATA_GO_KR_KEY가 없어요');

const dir = mkdtempSync(join(tmpdir(), 'jibalim-'));
// 출력은 버린다: 실패해도 키가 화면에 남지 않게 한다
const run = (args, step) => {
  try {
    return execSync(`npx supabase ${args}`, { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  } catch {
    throw new Error(`${step} 단계에서 실패했어요`);
  }
};
try {
  const keys = JSON.parse(run(`projects api-keys --remote=${ref} --reveal -o json`, '서버 키 읽기'));
  const secrets = JSON.parse(run(`secrets list --remote=${ref} -o json`, '함수 키 지문 읽기'));
  const row = (Array.isArray(secrets) ? secrets : secrets.secrets).find((s) => s.name === 'SUPABASE_SERVICE_ROLE_KEY');
  const digest = row?.value ?? row?.digest;
  const service = keys.map((k) => k.api_key).find((k) => k && createHash('sha256').update(k).digest('hex') === digest);
  if (!/^[\w.-]+$/.test(service ?? '')) throw new Error('함수가 받는 서버 키를 찾지 못했어요');
  console.log('서버 키가 함수가 받는 키와 같아요');
  if (check) {
    console.log('확인만 했어요. 바뀐 것은 없어요.');
  } else {
    const env = join(dir, 'keys.env');
    writeFileSync(env, `${lines.join('\n')}\n`, { mode: 0o600 });
    run(`secrets set --remote=${ref} --yes --env-file "${env}"`, '함수 키 등록');
    console.log('1/2 함수 키를 넣었어요');

    const sql = join(dir, 'vault.sql');
    const put = (name, value) =>
      `if exists (select 1 from vault.secrets where name = '${name}') then perform vault.update_secret((select id from vault.secrets where name = '${name}'), '${value}'); else perform vault.create_secret('${value}', '${name}'); end if;`;
    writeFileSync(sql, `do $$ begin ${put('ingest_project_url', `https://${ref}.supabase.co`)} ${put('ingest_service_role_key', service)} end $$;\n`, { mode: 0o600 });
    run(`db query --remote=${ref} --yes -f "${sql}"`, '자동 수집 키 등록');
    console.log('2/2 자동 수집 키를 넣었어요. 끝났어요!');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

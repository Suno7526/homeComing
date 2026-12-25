// 매일 점검 4가지를 함께 돌리고 docs/audits/YYYY-MM-DD.md에 남긴다 (읽기 전용).
// 실행: npm run audit:daily            → 운영 서버
//  1) 놓친 공고·새 출처 후보(coverage)  2) 기관 원문과 같은지(data)  3) 추천이 맞는지(reco)  4) 채울 수 있는데 빈 값(fill)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const run = (args) =>
  new Promise((done) => {
    const p = spawn(process.execPath, ['--no-warnings', ...args, '--remote'], { env: process.env });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ out: out.trim(), code }));
  });

const results = await Promise.all([
  run(['scripts/coverage-audit.ts', '--days', '14']),
  run(['scripts/data-audit.ts']),
  run(['--import', './scripts/lib/ts-resolve.mjs', 'scripts/reco-audit.ts']),
  run(['scripts/fill-audit.ts']),
]);
const day = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const text = `${results.map((r) => r.out + (r.code ? `\n\n**점검이 오류로 끝남 (코드 ${r.code})**` : '')).join('\n\n---\n\n')}\n`;
mkdirSync('docs/audits', { recursive: true });
writeFileSync(`docs/audits/${day}.md`, text);
console.log(text);
if (results.some((r) => r.code)) process.exitCode = 1;

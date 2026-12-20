// 개인정보 처리방침을 웹 게시용 마크다운으로 내보낸다. 원본은 앱 화면과 같은 src/content/privacy.json 하나.
// 실행: node apps/mobile/scripts/export-privacy.mjs  → docs/privacy-policy.md
// {{…}} 자리표시가 남아 있으면 경고한다 (출시 전에 채워야 한다).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'content', 'privacy.json');
const dest = join(here, '..', '..', '..', 'docs', 'privacy-policy.md');
const p = JSON.parse(readFileSync(src, 'utf8'));

const lines = [
  `# ${p.title}`,
  '',
  `> 이 파일은 \`apps/mobile/src/content/privacy.json\`에서 만든다. 직접 고치지 말고 JSON을 고친 뒤 \`node apps/mobile/scripts/export-privacy.mjs\`를 실행한다.`,
  '',
  `시행일: ${p.effective}`,
  '',
  p.intro,
  '',
];
for (const s of p.sections) {
  lines.push(`## ${s.title}`, '');
  for (const line of s.body) lines.push(line.startsWith('- ') ? line : `${line}\n`);
  lines.push('');
}
const md = lines.join('\n').replace(/\n{3,}/g, '\n\n');
writeFileSync(dest, md);

const left = [...new Set(md.match(/\{\{[^}]+\}\}/g) ?? [])];
console.log(`docs/privacy-policy.md 작성 (${p.sections.length}개 절)`);
if (left.length) console.warn(`채워야 할 자리표시: ${left.join(', ')}`);

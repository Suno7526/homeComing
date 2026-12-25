// 빈 값 점검 (읽기 전용): 지금 보이는 공고에서 비어 있는 항목을 출처별로 세고, 채울 수 있는데 빈 금액을 따로 알린다.
// 실행: npm run audit:fill -- --remote [--fail-on-problem]
import { appendFileSync } from 'node:fs';

import { openNoticesFilter } from '../packages/shared/src/notice.ts';
import { connect, rows } from './lib/db.ts';
import { FIELDS, blanks, fixablePrice, type FillCard } from './lib/fill-check.ts';

const now = new Date();
const cards = await rows<FillCard & { id: string }>(connect(), `notice_cards?select=*&or=(${encodeURIComponent(openNoticesFilter(now))})&order=id`);
const lines = ['# 빈 값 점검', '', `보이는 공고 ${cards.length}건`, '', `| 출처 | 공고 | ${FIELDS.map((f) => `${f} 없음`).join(' | ')} |`, `| --- | ---: |${FIELDS.map(() => ' ---: |').join('')}`];
const row = (name: string, list: FillCard[]) => {
  const all = list.flatMap(blanks);
  lines.push(`| ${name} | ${list.length} | ${FIELDS.map((f) => all.filter((x) => x === f).length).join(' | ')} |`);
};
for (const s of [...new Set(cards.map((c) => c.source))].sort()) row(s, cards.filter((c) => c.source === s));
row('**합계**', cards);
const fixable = cards.flatMap((c) => {
  const why = fixablePrice(c, now);
  return why ? [`- [${c.source}] ${c.title.slice(0, 55)} — ${why}`] : [];
});
if (fixable.length) lines.push('', `## 채울 수 있는데 금액이 빈 공고 ${fixable.length}건`, ...fixable);
lines.push('', `**채울 수 있는 빈 금액 ${fixable.length}건**`);
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
if (process.argv.includes('--fail-on-problem') && fixable.length) process.exitCode = 1;

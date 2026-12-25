// 추천 품질 점검 (읽기 전용): 가상 사용자 여러 명에게 지금 공고를 추천해 보고, 말이 안 되는 결과를 찾는다.
// 실행: npm run audit:reco -- --remote [--fail-on-problem]
//  - 추천은 앱과 같은 함수(@homecoming/reco rankNotices)로 계산하고, 검사는 lib/reco-check.ts가 따로 한다
import { appendFileSync } from 'node:fs';

import { isStrongMatch, matchReasons, rankNotices, type NoticeEligibility, type RecoNotice } from '../packages/reco/src/index.ts';
import { openNoticesFilter } from '../packages/shared/src/notice.ts';
import { connect, rows } from './lib/db.ts';
import { PERSONAS, checkRanked, titleConflicts } from './lib/reco-check.ts';

const now = new Date();
const db = connect();
type Card = Record<string, unknown> & { id: string; title: string; source: string };
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const cards = await rows<Card>(db, `notice_cards?select=*&or=(${encodeURIComponent(openNoticesFilter(now))})&order=id`);
const rules: (NoticeEligibility & { notice_id: string })[] = [];
for (let i = 0; i < cards.length; i += 60) {
  rules.push(...(await rows<NoticeEligibility & { notice_id: string }>(db, `notice_eligibility?select=*&notice_id=in.(${cards.slice(i, i + 60).map((c) => c.id).join(',')})&order=notice_id,target_group`)));
}
const notices = cards.map((c) => ({
  id: c.id,
  source: c.source,
  title: c.title,
  category: c.category,
  supply_type: c.supply_type,
  house_type: c.supply_type ?? c.house_type,
  region_sido: c.region_sido,
  region_sigungu: c.region_sigungu,
  region_areas: c.region_areas,
  announce_date: c.announce_date,
  subscription_starts_at: c.subscription_starts_at,
  subscription_ends_at: c.subscription_ends_at,
  price_deposit_min: num(c.deposit_min),
  price_rent_min: num(c.rent_min),
  price_pairs: c.price_pairs ?? null,
  price_sale_min: num(c.sale_min),
  area_min: num(c.area_min),
  area_max: num(c.area_max),
  eligibility: rules
    .filter((r) => r.notice_id === c.id)
    .map((r) => ({ ...r, asset_limit: num(r.asset_limit), car_asset_limit: num(r.car_asset_limit), parse_confidence: num(r.parse_confidence) })),
})) as unknown as (RecoNotice & { source: string })[];

const lines = ['# 추천 품질 점검', '', `보이는 공고 ${notices.length}건 × 가상 사용자 ${PERSONAS.length}명`, '', '| 가상 사용자 | 맞음 | 확인 필요 | 안 맞음 | 잘 맞아요 | 첫 추천 |', '| --- | ---: | ---: | ---: | ---: | --- |'];
const problems: string[] = [];
for (const p of PERSONAS) {
  const ranked = rankNotices(p.profile, null, notices, { now, includeIneligible: true });
  const n = (s: string) => ranked.filter((r) => r.eligibility.status === s).length;
  const strong = ranked.filter(isStrongMatch);
  const top = ranked[0];
  lines.push(`| ${p.name} | ${n('eligible')} | ${n('maybe')} | ${n('ineligible')} | ${strong.length} | ${top ? `${top.notice.title.slice(0, 30)} (${top.score}점, ${matchReasons(top).join('·') || '이유 없음'})` : '-'} |`);
  problems.push(...ranked.flatMap((r) => checkRanked(p, r).map((m) => `${p.name} ← ${r.notice.title.slice(0, 45)}: ${m}`)));
}
const conflicts = notices.flatMap((n) => titleConflicts(n).map((m) => `[${n.source}] ${n.title.slice(0, 50)}: ${m}`));
const noRules = notices.filter((n) => !n.eligibility?.length).map((n) => `[${n.source}] ${n.title.slice(0, 60)}`);
const section = (t: string, l: string[]) => l.length && lines.push('', `## ${t} ${l.length}건`, ...l.map((x) => `- ${x}`));
section('잘못된 추천', problems);
section('제목과 자격 조건이 어긋남', conflicts);
section('자격 조건을 못 읽은 공고 (늘 "확인 필요"로만 보임)', noRules);
lines.push('', `**문제 ${problems.length + conflicts.length}건**, 자격 조건 없음 ${noRules.length}건`);
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
if (process.argv.includes('--fail-on-problem') && problems.length + conflicts.length) process.exitCode = 1;

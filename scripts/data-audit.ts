// 데이터 진위 점검 (읽기 전용): 앱에 보이는 공고의 접수일·면적·금액·모집 수가 기관 원문과 같은지 다시 읽어 비교한다.
// 실행: npm run audit:data -- --remote [--limit 80] [--fail-on-mismatch]
//  - LH·SH·GH·지방공사: 공고 상세 화면(robots.txt 허용 경로만), 마이홈 자료: 마이홈포털 상세 화면, 청약홈: 공식 API
//  - 비교 규칙은 lib/compare.ts. 수집기 파서를 쓰지 않는다. 같은 기관은 2초 간격, 기관끼리는 함께. 읽은 화면은 저장하지 않는다
//  - "원문 화면에 없음"은 틀렸다는 뜻이 아니다 (첨부 공고문에만 적힌 값). 불일치만 문제로 센다
import { appendFileSync } from 'node:fs';

import { openNoticesFilter } from '../packages/shared/src/notice.ts';
import { attributeText, compareDates, compareNumbers, hasNumber, pageText, sanity, type Finding, type SanityInput } from './lib/compare.ts';
import { connect, rows } from './lib/db.ts';

const UA = 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)';
const args = process.argv.slice(2);
const LIMIT = Number(args[args.indexOf('--limit') + 1]) || 200;

type Card = SanityInput & { id: string; source: string; title: string; agency_name: string };
interface Notice {
  id: string;
  source_notice_id: string;
  detail_url: string | null;
  myhome: { pblancId?: string; houseSn?: string; pcUrl?: string }[] | null;
}
interface HouseType {
  notice_id: string;
  exclusive_area: number | string | null;
  deposit: number | string | null;
  monthly_rent: number | string | null;
  sale_price: number | string | null;
}
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const db = connect();
const cards = (await rows<Card>(db, `notice_cards?select=*&or=(${encodeURIComponent(openNoticesFilter(new Date()))})&order=id`)).slice(0, LIMIT);
const ids = cards.map((c) => c.id);
const chunk = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const byIds = async <T>(q: string, col: string) => (await Promise.all(chunk(ids, 60).map((l) => rows<T>(db, `${q}&${col}=in.(${l.join(',')})&order=id`)))).flat();
const [notices, types] = await Promise.all([
  byIds<Notice>('notices?select=id,source_notice_id,detail_url,myhome:raw->myhome', 'id'),
  byIds<HouseType>('notice_house_types?select=notice_id,exclusive_area,deposit,monthly_rent,sale_price', 'notice_id'),
]);

interface Result {
  card: Card;
  findings: Finding[];
  sanity: string[];
  /** 원문을 읽지 못한 이유 */
  error: string | null;
  url: string;
}

function sourceUrl(card: Card, n: Notice): string | null {
  if (card.source === 'myhome') {
    const [kind, id] = n.source_notice_id.split(':');
    return `https://www.myhome.go.kr/hws/portal/sch/${kind === 'rent' ? 'selectRsdtRcritNtcDetailView' : 'selectLttotHouseDetailView'}.do?pblancId=${id}`;
  }
  // 엘리스는 본문이 그림이라 글자로 견줄 수 없다. 청약홈은 API로 본다
  return card.source === 'elyes' || card.source === 'applyhome' ? null : n.detail_url;
}

async function get(url: string, text = pageText): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(50_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return text(await res.text());
}

let applyhome: Promise<Map<string, Record<string, unknown>>> | null = null;
/** 청약홈 공식 API의 최근 공고 (공공분양 + 민간임대) */
function applyhomeItems() {
  applyhome ??= (async () => {
    const raw = (process.env.DATA_GO_KR_KEY ?? '').trim().replace(/^"|"$/g, '');
    if (!raw) throw new Error('DATA_GO_KR_KEY 없음');
    const out = new Map<string, Record<string, unknown>>();
    const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
    for (const op of ['getAPTLttotPblancDetail', 'getPblPvtRentLttotPblancDetail', 'getUrbtyOfctlLttotPblancDetail', 'getRemndrLttotPblancDetail', 'getOPTLttotPblancDetail']) {
      const u = new URL(`https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/${op}`);
      u.searchParams.set('page', '1');
      u.searchParams.set('perPage', '500');
      u.searchParams.set('cond[RCRIT_PBLANC_DE::GTE]', since);
      u.searchParams.set('serviceKey', raw.includes('%') ? decodeURIComponent(raw) : raw);
      const res = await fetch(u);
      if (!res.ok) throw new Error(`청약홈 API HTTP ${res.status}`);
      const json = (await res.json()) as { data?: Record<string, unknown>[] };
      for (const it of json.data ?? []) out.set(`${String(it.HOUSE_MANAGE_NO)}/${String(it.PBLANC_NO)}`, it);
    }
    return out;
  })();
  return applyhome;
}

async function check(card: Card): Promise<Result> {
  const n = notices.find((x) => x.id === card.id)!;
  const mine = types.filter((t) => t.notice_id === card.id);
  const r: Result = { card, findings: [], sanity: sanity({ ...card, ...Object.fromEntries(['deposit_min', 'deposit_max', 'rent_min', 'rent_max', 'sale_min', 'area_min', 'area_max', 'supply_count_total'].map((k) => [k, num(card[k as keyof Card])])) } as SanityInput), error: null, url: n.detail_url ?? '' };
  try {
    if (card.source === 'applyhome') {
      const it = (await applyhomeItems()).get(n.source_notice_id);
      if (!it) throw new Error('청약홈 API에 없음');
      const text = `접수기간 : ${String(it.RCEPT_BGNDE ?? it.SUBSCRPT_RCEPT_BGNDE)} ~ ${String(it.RCEPT_ENDDE ?? it.SUBSCRPT_RCEPT_ENDDE)} 공급 ${String(it.TOT_SUPLY_HSHLDCO)} 세대`;
      r.findings = [...compareDates(text, card.subscription_starts_at, card.subscription_ends_at), compareNumbers('모집 수', text, [num(card.supply_count_total)])].filter((x): x is Finding => !!x);
      return r;
    }
    const url = sourceUrl(card, n);
    if (!url) throw new Error('본문이 그림이라 글자로 견줄 수 없음');
    r.url = url;
    const text = await get(url);
    r.findings = [
      ...compareDates(text, card.subscription_starts_at, card.subscription_ends_at),
      compareNumbers('전용면적', text, mine.map((t) => num(t.exclusive_area))),
      ...(card.source === 'lh' || card.source === 'myhome' ? [] : [compareNumbers('보증금', text, mine.length && mine.some((t) => t.deposit !== null) ? mine.map((t) => num(t.deposit)) : [num(card.deposit_min)]), compareNumbers('월세', text, mine.length && mine.some((t) => t.monthly_rent !== null) ? mine.map((t) => num(t.monthly_rent)) : [num(card.rent_min)])]),
      compareNumbers('분양가', text, mine.map((t) => num(t.sale_price))),
    ].filter((x): x is Finding => !!x);
  } catch (e) {
    r.error = e instanceof Error ? e.message : String(e);
  }
  return r;
}

/** LH·마이홈 임대의 금액은 마이홈포털 상세 화면에 있다 (LH 화면은 "공고문 확인"이라고만 적는다) */
async function checkMyhomeAmounts(card: Card): Promise<Finding[]> {
  const n = notices.find((x) => x.id === card.id)!;
  const deposit = num(card.deposit_min);
  const rent = num(card.rent_min);
  if ((card.source !== 'lh' && card.source !== 'myhome') || (deposit === null && rent === null)) return [];
  const list = (Array.isArray(n.myhome) ? n.myhome : []).filter((m) => m.pblancId && m.houseSn);
  let text = '';
  // 단지마다 화면이 따로라 앞 4개까지 이어 본다
  for (const m of list.slice(0, 4)) {
    const page = /Lttot/.test(m.pcUrl ?? '') ? 'selectLttotHouseDetailView' : 'selectRsdtRcritNtcDetailView';
    text += await get(`https://www.myhome.go.kr/hws/portal/sch/${page}.do?pblancId=${m.pblancId}&houseSn=${m.houseSn}`, attributeText).catch(() => '');
    if ([deposit, rent].every((v) => v === null || hasNumber(text, v))) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return [compareNumbers('보증금', text, [deposit]), compareNumbers('월세', text, [rent])].filter((x): x is Finding => !!x);
}

// 기관(호스트)마다 한 줄로 세워 2초 간격
const queues = new Map<string, Card[]>();
for (const c of cards) {
  const u = notices.find((n) => n.id === c.id);
  const host = u ? (sourceUrl(c, u) ? new URL(sourceUrl(c, u)!).host : c.source) : c.source;
  queues.set(host, [...(queues.get(host) ?? []), c]);
}
const amounts = (async () => {
  const out = new Map<string, Finding[]>();
  for (const c of cards) {
    const f = await checkMyhomeAmounts(c);
    out.set(c.id, f);
    if (f.length) await new Promise((r) => setTimeout(r, 1500));
  }
  return out;
})();
const results = (
  await Promise.all(
    [...queues.values()].map(async (list) => {
      const out: Result[] = [];
      for (const c of list) {
        const t = Date.now();
        out.push(await check(c));
        if (c.source !== 'applyhome') await new Promise((r) => setTimeout(r, Math.max(0, 2000 - (Date.now() - t))));
      }
      return out;
    }),
  )
).flat();
for (const [id, f] of await amounts) results.find((r) => r.card.id === id)?.findings.push(...f);

// 같은 기관·같은 제목·같은 접수일이 둘 이상이면 중복으로 보인다
const dup = new Map<string, Card[]>();
for (const c of cards) {
  const k = `${c.agency_name}|${c.title.replace(/^\s*(\[[^\]]*\]\s*)+/, '').replace(/\s/g, '')}|${c.subscription_starts_at}|${c.subscription_ends_at}`;
  dup.set(k, [...(dup.get(k) ?? []), c]);
}
const dups = [...dup.values()].filter((l) => l.length > 1);

const lines: string[] = ['# 데이터 진위 점검', '', `보이는 공고 ${cards.length}건을 기관 원문과 비교`, '', '| 항목 | 일치 | 불일치 | 원문 화면에 없음 |', '| --- | ---: | ---: | ---: |'];
const fields = [...new Set(results.flatMap((r) => r.findings.map((f) => f.field)))];
for (const f of fields) {
  const n = (v: string) => results.flatMap((r) => r.findings).filter((x) => x.field === f && x.verdict === v).length;
  lines.push(`| ${f} | ${n('match')} | ${n('mismatch')} | ${n('absent')} |`);
}
const bad = results.filter((r) => r.findings.some((f) => f.verdict === 'mismatch'));
const odd = results.filter((r) => r.sanity.length);
const unread = results.filter((r) => r.error);
const name = (r: Result) => `[${r.card.source}] ${r.card.title.slice(0, 50)}`;
const section = (title: string, list: string[]) => list.length && lines.push('', `## ${title} ${list.length}건`, ...list.map((l) => `- ${l}`));
section('원문과 다름', bad.map((r) => `${name(r)} — ${r.findings.filter((f) => f.verdict === 'mismatch').map((f) => `${f.field}: 우리 ${f.ours} / 원문 ${f.source}`).join('; ')} (${r.url})`));
section('값이 이상함', odd.map((r) => `${name(r)} — ${r.sanity.join('; ')}`));
section('중복으로 보임', dups.map((l) => `${l.map((c) => c.title.slice(0, 40)).join(' = ')}`));
section('원문 화면에서 확인 안 됨', results.filter((r) => r.findings.some((f) => f.verdict === 'absent')).map((r) => `${name(r)} — ${r.findings.filter((f) => f.verdict === 'absent').map((f) => `${f.field} ${f.ours}`).join('; ')}`));
section('원문을 못 읽음', unread.map((r) => `${name(r)} — ${r.error}`));
const problems = bad.length + odd.length + dups.length;
lines.push('', `**문제 ${problems}건** (원문과 다름 ${bad.length}, 이상한 값 ${odd.length}, 중복 ${dups.length}), 못 읽음 ${unread.length}건`);
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
if (args.includes('--fail-on-mismatch') && problems) process.exitCode = 1;

// 수집 누락 점검 (읽기 전용). 기관 게시판·청약홈 원본 목록을 다시 읽어 우리 DB(notices)와 대조한다.
// 실행: node --env-file=.env scripts/coverage-audit.ts [--days 28] [--skip-boards] [--fail-on-missing]
//  - DB는 환경 변수 SUPABASE_URL·SUPABASE_ANON_KEY, 없으면 apps/mobile/.env.local의 Supabase 주소·anon 키로 읽는다 (공고는 공개 읽기)
//  - 매일 점검: .github/workflows/coverage-audit.yml (결과는 Actions 요약 화면, 빠짐이 있으면 실패로 끝나 알림)
//  - 게시판은 수집과 같은 User-Agent, 요청 간격 2초, 기간 안의 쪽만 읽는다. 저장·재게시하지 않는다
//  - 결과: 출처별 "원본 n건 / DB에 있음 m건 / 빠짐" + 빠진 공고 목록, 수집 범위 밖(민간 분양 등) 요약
import { appendFileSync, readFileSync } from 'node:fs';

import { parseApplyhomeResponse, type ApplyhomeItem } from '../supabase/functions/_shared/ingest/applyhome.ts';
import { GH_BASE, GH_BOARDS, ghKey, parseGhList, type GhBoard, type GhListItem } from '../supabase/functions/_shared/ingest/gh.ts';
import { SH_BOARD, SH_LIST_FORM, isShRecruit, parseShList, type ShListItem } from '../supabase/functions/_shared/ingest/sh.ts';
import { parseSocoList, type SocoItem } from '../supabase/functions/_shared/ingest/soco.ts';

const UA = 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)';
const args = process.argv.slice(2);
const DAYS = Number(args[args.indexOf('--days') + 1]) || 28;
const SKIP_BOARDS = args.includes('--skip-boards');
const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastBoardCall = 0;
async function board(url: string, init: RequestInit = {}): Promise<string> {
  const wait = lastBoardCall + 2000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastBoardCall = Date.now();
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.text();
}
const form = (p: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(p).toString(),
});

/** "2026.12.14" / "20261214" / "2026-12-14" → "2026-12-14" */
function day(v: unknown): string | null {
  const m = /(\d{4})[.\-/]?\s?(\d{1,2})[.\-/]?\s?(\d{1,2})/.exec(String(v ?? ''));
  return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : null;
}
const squash = (s: string) => s.replace(/\[[^\]]*\]|\([^)]*\)|[\s·,.\-]/g, '').toLowerCase();

// ───────── DB ─────────
interface DbNotice {
  source: string;
  source_notice_id: string;
  title: string;
  agency_name: string;
}
function mobileEnv(): { url: string; key: string } {
  // GitHub Actions(매일 점검)는 환경 변수로 받는다
  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY };
  const s = readFileSync(new URL('../apps/mobile/.env.local', import.meta.url), 'utf8');
  const g = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(s)?.[1]?.trim() ?? '';
  return { url: g('EXPO_PUBLIC_SUPABASE_URL'), key: g('EXPO_PUBLIC_SUPABASE_ANON_KEY') };
}
async function dbNotices(): Promise<DbNotice[]> {
  const { url, key } = mobileEnv();
  const out: DbNotice[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${url}/rest/v1/notices?select=source,source_notice_id,title,agency_name&order=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!res.ok) throw new Error(`DB 읽기 실패 HTTP ${res.status}`);
    const rows = (await res.json()) as DbNotice[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

// ───────── 보고 ─────────
interface Section {
  name: string;
  total: number;
  found: number;
  missing: string[];
  notes: string[];
}
const sections: Section[] = [];
function report(s: Section) {
  sections.push(s);
  const pct = s.total ? Math.round((s.found / s.total) * 100) : 100;
  console.log(`\n## ${s.name}: 원본 ${s.total}건 / DB ${s.found}건 (${pct}%)`);
  for (const m of s.missing.slice(0, 40)) console.log(`  - 빠짐: ${m}`);
  if (s.missing.length > 40) console.log(`  … 외 ${s.missing.length - 40}건`);
  for (const n of s.notes) console.log(`  · ${n}`);
}

// ───────── 게시판 ─────────
async function auditGh(db: Set<string>) {
  for (const b of Object.keys(GH_BOARDS) as GhBoard[]) {
    const items: GhListItem[] = [];
    let prev: string | null = null;
    for (let page = 1; page <= 30; page += 1) {
      const html = await board(`${GH_BASE}/sb/sr/${b}/selectPbancRentHouseList.do`, form({ pageIndex: String(page), currentPage: String(page), page: String(page) }));
      const rows = parseGhList(html, b);
      if (!rows.length || rows[0]?.pbancNo === prev) break;
      prev = rows[0]?.pbancNo ?? null;
      items.push(...rows);
      if (rows.every((r) => (r.posted ?? '9') < since)) break;
    }
    const inWindow = items.filter((r) => (r.posted ?? '9') >= since);
    // 기간 밖이어도 아직 접수 중인 공고는 함께 본다 (수집은 앞 2쪽만 읽는다)
    const openOld = items.filter((r) => (r.posted ?? '9') < since && (r.deadline ?? '') >= today);
    const target = [...inWindow, ...openOld];
    const missing = target.filter((r) => !db.has(ghKey(r.board, r.pbancNo)));
    report({
      name: `GH ${GH_BOARDS[b]} (${b})`,
      total: target.length,
      found: target.length - missing.length,
      missing: missing.map((r) => `${r.posted} ${r.title} [${r.status ?? ''}]`),
      notes: openOld.length ? [`기간 밖이지만 접수 중인 공고 ${openOld.length}건 포함`] : [],
    });
  }
}

async function auditSh(db: Set<string>) {
  const items: ShListItem[] = [];
  let prev: string | null = null;
  for (let page = 1; page <= 15; page += 1) {
    const parsed = parseShList(await board(`${SH_BOARD}list.do`, form({ page: String(page), ...SH_LIST_FORM })));
    if (!parsed.items.length || parsed.items[0]?.seq === prev) break;
    prev = parsed.items[0]?.seq ?? null;
    items.push(...parsed.items);
    if (parsed.items.every((r) => (r.posted ?? '9') < since)) break;
  }
  const inWindow = items.filter((r) => (r.posted ?? '9') >= since);
  const recruit = inWindow.filter((r) => isShRecruit(r.title));
  const missing = recruit.filter((r) => !db.has(r.seq));
  report({
    name: 'SH 모집공고 (m_247)',
    total: recruit.length,
    found: recruit.length - missing.length,
    missing: missing.map((r) => `${r.posted} ${r.title}`),
    notes: [`기간 안 게시글 ${inWindow.length}건 중 모집 공고로 본 것 ${recruit.length}건 (당첨자 발표·안내 글 제외)`],
  });
}

async function auditSoco(db: Set<string>) {
  const items: SocoItem[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const json = JSON.parse(
      await board('https://soco.seoul.go.kr/youth/pgm/home/yohome/bbsListJson.json', form({ bbsId: 'BMSR00015', pageIndex: String(page) })),
    ) as unknown;
    const parsed = parseSocoList(json);
    if (!parsed.ok || !parsed.value.items.length) break;
    items.push(...parsed.value.items);
    if (parsed.value.items.every((r) => (day(r.optn1) ?? '9') < since) || page >= parsed.value.totalPages) break;
  }
  const target = items.filter((r) => (day(r.optn1) ?? '9') >= since);
  const missing = target.filter((r) => !db.has(String(r.boardId)));
  report({
    name: '서울 청년안심주택 (soco)',
    total: target.length,
    found: target.length - missing.length,
    missing: missing.map((r) => `${day(r.optn1)} ${r.nttSj}`),
    notes: [],
  });
}

// 롯데 엘리스 (민간임대: 롯데캐슬 재임대·어바니엘 등). 모집 글 ↔ `elyes` id(글 번호)
async function auditElyes(ids: Set<string>) {
  const rows: { nt_idx2?: string | number; nt_title?: string; row_input_date?: string }[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const json = JSON.parse(
      await board('https://www.elyes.co.kr/post/data/recruit/list', {
        ...form({ i_iNowPageNo: String(page) }),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      }),
    ) as { recruitList?: { nt_idx2?: string | number; nt_title?: string; row_input_date?: string }[] };
    const list = json.recruitList ?? [];
    if (!list.length) break;
    rows.push(...list);
    if (list.every((r) => (day(r.row_input_date) ?? '9') < since)) break;
  }
  const unescape = (t: string) => t.replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  const inWindow = rows.filter((r) => (day(r.row_input_date) ?? '9') >= since);
  // "접수 현황"은 결과 안내 글
  const recruit = inWindow.filter((r) => /모집/.test(r.nt_title ?? '') && !/현황/.test(r.nt_title ?? ''));
  const hit = recruit.filter((r) => ids.has(String(r.nt_idx2 ?? '')));
  report({
    name: '롯데 엘리스 (elyes.co.kr)',
    total: recruit.length,
    found: hit.length,
    missing: recruit.filter((r) => !hit.includes(r)).map((r) => `${day(r.row_input_date)} ${unescape(r.nt_title ?? '')}`),
    notes: [`기간 안 글 ${inWindow.length}건 중 모집 공고 ${recruit.length}건 ("접수 현황" 글 제외). 글 번호로 대조`],
  });
}

// ───────── 청약홈 ─────────
const APPLYHOME = 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/';
function serviceKey(): string {
  const raw = (process.env.DATA_GO_KR_KEY ?? '').trim().replace(/^"|"$/g, '');
  if (!raw) throw new Error('DATA_GO_KR_KEY가 없다 (node --env-file=.env 로 실행)');
  return raw.includes('%') ? decodeURIComponent(raw) : raw;
}
async function applyhome(op: string): Promise<ApplyhomeItem[]> {
  const items: ApplyhomeItem[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const u = new URL(APPLYHOME + op);
    u.searchParams.set('page', String(page));
    u.searchParams.set('perPage', '500');
    u.searchParams.set('serviceKey', serviceKey());
    const parsed = parseApplyhomeResponse(await (await fetch(u)).json(), 'applyhome_public_support');
    if (!parsed.ok) throw new Error(`${op}: ${parsed.error.message}`);
    items.push(...parsed.value.items);
    if (!parsed.value.items.length || items.length >= parsed.value.totalCount) break;
  }
  return items.filter((it) => (day(it.RCRIT_PBLANC_DE) ?? '') >= since);
}

/** 공공 사업주체 (공공분양·공공 무순위는 우리 범위) */
const PUBLIC_BODY = /한국토지주택공사|LH|주택도시공사|도시공사|개발공사|도시개발공사|주택공사|지방공사|도시관리공사|에스에이치|SH공사/;

async function auditApplyhome(db: DbNotice[]) {
  const ids = new Set(db.filter((n) => n.source === 'applyhome').map((n) => n.source_notice_id));
  // 기관마다 이름을 조금씩 다르게 쓴다 ("수원당수지구 B-3블록" ↔ "수원당수 B-3블록"): 지구·블록·BL을 지우고 앞 6글자로 대조
  const key = (t: string) => squash(t).replace(/^정정공고/, '').replace(/지구|블록|bl/g, '');
  const titles = db.map((n) => key(n.title));
  const titleHit = (name: string) => {
    const k = key(name).slice(0, 6);
    return k.length >= 4 && titles.some((t) => t.includes(k));
  };
  const idOf = (it: ApplyhomeItem) => `${it.HOUSE_MANAGE_NO}/${it.PBLANC_NO}`;

  // 1) 지금 받는 것: 공공지원민간임대 전부 + 도시형·오피스텔 중 민간임대 → id로 대조
  const pps = await applyhome('getPblPvtRentLttotPblancDetail');
  const urbty = (await applyhome('getUrbtyOfctlLttotPblancDetail')).filter((it) => String(it.HOUSE_DTL_SECD_NM ?? '') === '민간임대');
  for (const [name, list] of [
    ['청약홈 공공지원민간임대', pps],
    ['청약홈 도시형·오피스텔 민간임대', urbty],
  ] as const) {
    const missing = list.filter((it) => !ids.has(idOf(it)));
    report({ name, total: list.length, found: list.length - missing.length, missing: missing.map((it) => `${day(it.RCRIT_PBLANC_DE)} ${it.HOUSE_NM} (${it.BSNS_MBY_NM ?? ''})`), notes: [] });
  }

  // 2) 받지 않는 것: APT 분양(국민=공공분양, 민영=민간 분양), 무순위·임의공급 → 공공 사업주체만 제목으로 대조
  const apt = await applyhome('getAPTLttotPblancDetail');
  const pub = apt.filter((it) => String(it.HOUSE_DTL_SECD_NM ?? '') === '국민' || PUBLIC_BODY.test(String(it.BSNS_MBY_NM ?? '')));
  const pubMissing = pub.filter((it) => !titleHit(String(it.HOUSE_NM)));
  report({
    name: '청약홈 APT 공공분양 (국민주택·신혼희망타운·공공 사업주체) — 제목 대조',
    total: pub.length,
    found: pub.length - pubMissing.length,
    missing: pubMissing.map((it) => `${day(it.RCRIT_PBLANC_DE)} ${it.HOUSE_NM} (${it.BSNS_MBY_NM ?? ''}, ${it.HOUSE_SECD_NM}/${it.HOUSE_DTL_SECD_NM})`),
    notes: ['청약홈 APT 목록은 수집하지 않는다. LH 공공분양은 LH API로 받으므로 제목이 겹치면 "있음"으로 센다'],
  });
  const priv = apt.filter((it) => !pub.includes(it));
  const brands = new Map<string, number>();
  for (const it of priv) {
    const b = /(롯데캐슬|자이|래미안|힐스테이트|푸르지오|e편한세상|아이파크|더샵|SK뷰|한화포레나|디에트르|호반써밋|제일풍경채|우미린|금호어울림|두산위브|더팰리스|해링턴)/i.exec(String(it.HOUSE_NM))?.[1] ?? '기타';
    brands.set(b, (brands.get(b) ?? 0) + 1);
  }
  const lotte = priv.filter((it) => /롯데캐슬/.test(String(it.HOUSE_NM)));
  report({
    name: '청약홈 APT 민간 분양 (민영) — 수집 범위 밖',
    total: priv.length,
    found: priv.filter((it) => titleHit(String(it.HOUSE_NM))).length,
    missing: [],
    notes: [
      `브랜드별: ${[...brands].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`,
      ...lotte.map((it) => `롯데캐슬: ${day(it.RCRIT_PBLANC_DE)} ${it.HOUSE_NM} (${it.BSNS_MBY_NM ?? ''})`),
    ],
  });

  for (const [op, label] of [
    ['getRemndrLttotPblancDetail', '청약홈 무순위·재공급'],
    ['getOPTLttotPblancDetail', '청약홈 임의공급'],
  ] as const) {
    const list = await applyhome(op);
    const p = list.filter((it) => PUBLIC_BODY.test(String(it.BSNS_MBY_NM ?? '')));
    const miss = p.filter((it) => !titleHit(String(it.HOUSE_NM)));
    report({
      name: `${label} — 공공 사업주체만, 제목 대조`,
      total: p.length,
      found: p.length - miss.length,
      missing: miss.map((it) => `${day(it.RCRIT_PBLANC_DE)} ${it.HOUSE_NM} (${it.BSNS_MBY_NM ?? ''})`),
      notes: [`전체 ${list.length}건 중 민간 사업주체 ${list.length - p.length}건은 범위 밖`],
    });
  }
}

// ───────── 실행 ─────────
console.log(`# 수집 누락 점검 — 최근 ${DAYS}일 (${since} ~ ${today})`);
const db = await dbNotices();
const idsBy = (source: string) => new Set(db.filter((n) => n.source === source).map((n) => n.source_notice_id));
console.log(`DB 공고 ${db.length}건`);
const tasks: [string, () => Promise<void>][] = [
  ['청약홈', () => auditApplyhome(db)],
  ...(SKIP_BOARDS
    ? []
    : ([
        ['GH', () => auditGh(idsBy('gh'))],
        ['SH', () => auditSh(idsBy('sh'))],
        ['청년안심주택', () => auditSoco(idsBy('seoul_youth'))],
        ['롯데 엘리스', () => auditElyes(idsBy('elyes'))],
      ] as [string, () => Promise<void>][])),
];
for (const [name, run] of tasks) {
  try {
    await run();
  } catch (e) {
    console.log(`\n## ${name}: 점검 실패 — ${e instanceof Error ? e.message : String(e)}`);
  }
}
const total = sections.filter((s) => !s.name.includes('범위 밖'));
const missingCount = total.reduce((a, s) => a + s.missing.length, 0);
const summary = `범위 안 원본 ${total.reduce((a, s) => a + s.total, 0)}건 중 빠짐 ${missingCount}건`;
console.log(`\n# 요약: ${summary}`);

// GitHub Actions 요약 화면: 출처별 표 + 빠진 공고(그대로 다음 수집·새 출처 검토 목록이 된다)
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `# 수집 누락 점검 — 최근 ${DAYS}일 (${since} ~ ${today})`,
    '',
    `**${summary}**`,
    '',
    '| 출처 | 원본 | DB | 빠짐 |',
    '| --- | ---: | ---: | ---: |',
    ...sections.map((s) => `| ${s.name} | ${s.total} | ${s.found} | ${s.missing.length} |`),
    '',
    ...total.filter((s) => s.missing.length).flatMap((s) => [`### ${s.name}`, ...s.missing.slice(0, 40).map((m) => `- ${m}`), '']),
  ];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
// 매일 점검은 빠진 게 있으면 실패로 끝나 저장소 주인에게 알림이 간다
if (args.includes('--fail-on-missing') && missingCount > 0) process.exitCode = 1;

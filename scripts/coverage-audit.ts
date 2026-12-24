// 수집 누락 점검 (읽기 전용). 기관 게시판·청약홈 원본 목록을 다시 읽어 우리 DB(notices)와 대조한다.
// 실행: node --env-file=.env scripts/coverage-audit.ts [--remote] [--days 28] [--skip-boards] [--fail-on-missing]
//  - DB 연결은 lib/db.ts (공고는 공개 읽기). --remote면 운영 서버
//  - 매일 점검: .github/workflows/coverage-audit.yml (결과는 Actions 요약 화면, 빠짐이 있으면 실패로 끝나 알림)
//  - 게시판은 수집과 같은 User-Agent, 요청 간격 2초, 기간 안의 쪽만 읽는다. 저장·재게시하지 않는다
//  - 결과: 출처별 "원본 n건 / DB에 있음 m건 / 빠짐" + 빠진 공고 목록, 수집 범위 밖(민간 분양 등) 요약
import { appendFileSync } from 'node:fs';

import { parseApplyhomeResponse, type ApplyhomeItem } from '../supabase/functions/_shared/ingest/applyhome.ts';
import { GH_BASE, GH_BOARDS, ghKey, parseGhList, type GhBoard, type GhListItem } from '../supabase/functions/_shared/ingest/gh.ts';
import { SH_BOARD, SH_LIST_FORM, isShRecruit, parseShList, type ShListItem } from '../supabase/functions/_shared/ingest/sh.ts';
import { ENDPOINTS, type EndpointName } from '../supabase/functions/_shared/ingest/client.ts';
import { parseLhList } from '../supabase/functions/_shared/ingest/lh.ts';
import { LOCORP_BOARDS, LOCORP_IDS, isLocorpRecruit, locorpKey, parseLocorpHtml, parseLocorpJson, type LocorpItem } from '../supabase/functions/_shared/ingest/locorp.ts';
import { parseMyhomeResponse, type MyhomeItem } from '../supabase/functions/_shared/ingest/myhome.ts';
import { parseSocoList, type SocoItem } from '../supabase/functions/_shared/ingest/soco.ts';
import { connect, rows } from './lib/db.ts';

const UA = 'jibalim-ingest/0.1 (public housing notice alerts; low frequency; honors robots.txt)';
const args = process.argv.slice(2);
const DAYS = Number(args[args.indexOf('--days') + 1]) || 28;
const SKIP_BOARDS = args.includes('--skip-boards');
const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 기관(호스트)마다 요청 사이 2초. 기관끼리는 함께 읽는다 */
const nextCall = new Map<string, number>();
async function board(url: string, init: RequestInit = {}): Promise<string> {
  // 게시판이 잠깐 끊기는 일이 있어 연결 실패만 한 번 더 해 본다
  return boardOnce(url, init).catch(async (e: unknown) => {
    if (/HTTP 4/.test(String(e))) throw e;
    await sleep(5000);
    return boardOnce(url, init);
  });
}
async function boardOnce(url: string, init: RequestInit): Promise<string> {
  const host = new URL(url).host;
  const at = Math.max(Date.now(), nextCall.get(host) ?? 0);
  nextCall.set(host, at + 2000);
  await sleep(at - Date.now());
  const res = await fetch(url, { signal: AbortSignal.timeout(40_000), ...init, headers: { 'User-Agent': UA, ...(init.headers ?? {}) } });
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
  lh_pan_id: string | null;
  myhome: { pblancId?: string }[] | null;
}
const dbNotices = () => rows<DbNotice>(connect(), 'notices?select=source,source_notice_id,title,agency_name,lh_pan_id,myhome:raw->myhome&order=id');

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

// ───────── LH·마이홈 (공식 API 목록) ─────────
async function api(endpoint: EndpointName, params: Record<string, string>, keyName = 'serviceKey'): Promise<unknown> {
  const u = new URL(ENDPOINTS[endpoint]);
  for (const [k, v] of Object.entries({ ...params, [keyName]: serviceKey() })) u.searchParams.set(k, v);
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(u, { signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res.json();
    if (attempt >= 2) throw new Error(`${endpoint} HTTP ${res.status}`);
    await sleep(1000 * (attempt + 1));
  }
}

async function auditLh(db: DbNotice[]) {
  const ids = new Set(db.flatMap((n) => [n.lh_pan_id, n.source === 'lh' ? n.source_notice_id : null]));
  const dot = (d: string) => d.replace(/-/g, '.');
  const items = new Map<string, { title: string; at: string | null; type: string }>();
  // 05 분양주택, 06 임대주택, 13 주거복지(매입·전세), 39 신혼희망타운
  await Promise.all(
    ['05', '06', '13', '39'].map(async (type) => {
      for (let page = 1; page <= 10; page += 1) {
        const parsed = parseLhList(await api('lh_list', { UPP_AIS_TP_CD: type, PAN_NT_ST_DT: dot(since), CLSG_DT: '2099.12.31', PG_SZ: '100', PAGE: String(page) }, 'ServiceKey'));
        if (!parsed.ok) throw new Error(parsed.error.message);
        for (const it of parsed.value.items) items.set(it.PAN_ID, { title: it.PAN_NM, at: day(it.PAN_NT_ST_DT), type: it.AIS_TP_CD_NM ?? '' });
        if (parsed.value.items.length < 100) break;
      }
    }),
  );
  const list = [...items].filter(([, it]) => (it.at ?? '9') >= since);
  const missing = list.filter(([id]) => !ids.has(id));
  report({ name: 'LH 청약플러스 (공식 API)', total: list.length, found: list.length - missing.length, missing: missing.map(([, it]) => `${it.at} ${it.title} [${it.type}]`), notes: [] });
}

/** 우리가 게시판·API로 직접 받거나, 검토 뒤 직접 읽지 않기로 정한 기관(전북·강원·광명·광주). 여기 없는 마이홈 사업주체가 새 출처 후보다 */
const DIRECT_AGENCY = /한국토지주택|^LH|경기주택|경기도시|GH|서울주택|^SH|인천도시|iH|대구도시|울산도시|대전도시|경상북도개발|경북개발|경상남도개발|경남개발|충청남도개발|충남개발|안양도시|광명도시|광주광역시도시|광주도시|전북개발|강원개발|강원도개발|강원특별자치도개발/;

async function auditMyhome(db: DbNotice[]) {
  const ids = new Set(db.flatMap((n) => [...(Array.isArray(n.myhome) ? n.myhome : []).map((m) => String(m.pblancId ?? '')), ...(n.source === 'myhome' ? [n.source_notice_id.split(':').pop() ?? ''] : [])]));
  const agencies = new Map<string, number>();
  await Promise.all(
    (['myhome_rent', 'myhome_sale'] as const).map(async (endpoint) => {
      const items: MyhomeItem[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const parsed = parseMyhomeResponse(await api(endpoint, { yearMtBegin: since.slice(0, 7).replace('-', ''), yearMtEnd: today.slice(0, 7).replace('-', ''), numOfRows: '500', pageNo: String(page) }));
        if (!parsed.ok) throw new Error(parsed.error.message);
        items.push(...parsed.value.items);
        if (!parsed.value.items.length || items.length >= parsed.value.totalCount) break;
      }
      const byId = new Map(items.filter((it) => (day(it.rcritPblancDe) ?? '') >= since).map((it) => [String(it.pblancId), it]));
      for (const it of byId.values()) agencies.set(it.suplyInsttNm, (agencies.get(it.suplyInsttNm) ?? 0) + 1);
      // 마이홈 번호가 달라도 기관 게시판에서 받은 같은 공고가 있으면 빠진 것이 아니다
      const titles = new Set(db.map((n) => squash(n.title)));
      const missing = [...byId.values()].filter((it) => !ids.has(String(it.pblancId)) && !titles.has(squash(it.pblancNm)));
      report({ name: `마이홈 ${endpoint === 'myhome_rent' ? '임대' : '분양'} (공식 API)`, total: byId.size, found: byId.size - missing.length, missing: missing.map((it) => `${day(it.rcritPblancDe)} ${it.pblancNm} (${it.suplyInsttNm})`), notes: [] });
    }),
  );
  const fresh = [...agencies].filter(([a]) => !DIRECT_AGENCY.test(a.replace(/\s/g, '')));
  candidates.push(...fresh.map(([a, n]) => `${a} — 마이홈에 ${n}건. 자체 게시판은 아직 직접 읽지 않는다`));
}

/** 새 출처 후보: 다른 목록에는 나오는데 우리가 직접 읽지 않는 기관 */
const candidates: string[] = [];

async function auditLocorp(ids: Set<string>) {
  await Promise.all(
    LOCORP_IDS.map(async (id) => {
      const cfg = LOCORP_BOARDS[id];
      try {
        const items: LocorpItem[] = [];
        for (let page = 1; page <= Math.max(2, cfg.pages); page += 1) {
          const u = new URL(ENDPOINTS[cfg.endpoint]);
          for (const [k, v] of Object.entries(cfg.params(page))) u.searchParams.set(k, v);
          const body = await board(u.toString());
          const list = cfg.format === 'json' ? (parseLocorpJson(JSON.parse(body), id)?.items ?? []) : parseLocorpHtml(body, id);
          if (!list.length && page === 1) throw new Error('목록을 읽지 못했다 (형식이 바뀐 듯하다)');
          items.push(...list);
          if (!list.length || list.every((r) => (r.posted ?? '9') < since)) break;
        }
        const target = items.filter((r) => (r.posted ?? '9') >= since && r.rent && isLocorpRecruit(r.title));
        const missing = target.filter((r) => !ids.has(locorpKey(r)));
        report({ name: cfg.agency, total: target.length, found: target.length - missing.length, missing: missing.map((r) => `${r.posted} ${r.title}`), notes: [`기간 안 글 ${items.filter((r) => (r.posted ?? '9') >= since).length}건`] });
      } catch (e) {
        failed(cfg.agency, e);
      }
    }),
  );
}

// ───────── 실행 ─────────
/** 못 읽은 출처. 조용히 넘기면 "빠짐 0"으로 보인다 */
const failures: string[] = [];
function failed(name: string, e: unknown) {
  failures.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
}
console.log(`# 수집 누락 점검 — 최근 ${DAYS}일 (${since} ~ ${today})`);
const db = await dbNotices();
const idsBy = (source: string) => new Set(db.filter((n) => n.source === source).map((n) => n.source_notice_id));
console.log(`DB 공고 ${db.length}건`);
const tasks: [string, () => Promise<void>][] = [
  ['청약홈', () => auditApplyhome(db)],
  ['LH', () => auditLh(db)],
  ['마이홈', () => auditMyhome(db)],
  ...(SKIP_BOARDS
    ? []
    : ([
        ['GH', () => auditGh(idsBy('gh'))],
        ['SH', () => auditSh(idsBy('sh'))],
        ['청년안심주택', () => auditSoco(idsBy('seoul_youth'))],
        ['롯데 엘리스', () => auditElyes(idsBy('elyes'))],
        ['지방공사', () => auditLocorp(idsBy('locorp'))],
      ] as [string, () => Promise<void>][])),
];
await Promise.all(tasks.map(([name, run]) => run().catch((e: unknown) => failed(name, e))));
const total = sections.filter((s) => !s.name.includes('범위 밖'));
// 오늘 올라온 글은 다음 수집 회차에 들어온다. 빠짐과 따로 센다
const waiting = total.reduce((a, s) => a + s.missing.filter((m) => m.startsWith(today)).length, 0);
const missingCount = total.reduce((a, s) => a + s.missing.length, 0) - waiting;
const summary = `범위 안 원본 ${total.reduce((a, s) => a + s.total, 0)}건 중 빠짐 ${missingCount}건, 오늘 올라와 수집을 기다리는 글 ${waiting}건, 못 읽은 출처 ${failures.length}곳`;
if (failures.length) console.log(`\n## 못 읽은 출처\n${failures.map((f) => `  - ${f}`).join('\n')}`);
if (candidates.length) console.log(`\n## 새 출처 후보 (수집 전 robots.txt·약관 검토와 사용자 승인)\n${candidates.map((c) => `  - ${c}`).join('\n')}`);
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
    ...(failures.length ? ['### 못 읽은 출처', ...failures.map((f) => `- ${f}`), ''] : []),
    ...(candidates.length ? ['### 새 출처 후보', ...candidates.map((c) => `- ${c}`), ''] : []),
    ...total.filter((s) => s.missing.length).flatMap((s) => [`### ${s.name}`, ...s.missing.slice(0, 40).map((m) => `- ${m}`), '']),
  ];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
// 매일 점검은 빠진 게 있으면 실패로 끝나 저장소 주인에게 알림이 간다
if (args.includes('--fail-on-missing') && (missingCount > 0 || failures.length > 0)) process.exitCode = 1;

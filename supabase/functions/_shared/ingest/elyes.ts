// 롯데 엘리스(elyes.co.kr) 모집공고 게시판 어댑터. 롯데캐슬 재임대·어바니엘 공실세대·루미니 추가모집 같은 민간임대 공고.
// 목록 JSON(POST /post/data/recruit/list, 한 쪽 10건)의 제목만 쓴다. 본문은 이미지라서 읽지 않고 저장하지도 않는다.
// 제목에서 단지 이름과 접수 기간을 읽는다. 금액·세대수는 원문(이미지)에만 있다 → 원문 링크로 보낸다.
// robots.txt: Allow: / (2026-12-20 확인). 근거: docs/coverage-audit.md
import { cleanText, inferSchedule, kstEnd, kstStart, parseDate } from './parse.ts';
import { err, ok, type NoticePayload, type Result, type RoundPayload, type UnitPayload } from './types.ts';

export const ELYES_VIEW_URL = 'https://www.elyes.co.kr/post/recruit/detail?i_sNtCode=BHCT&nt_idx=';

export interface ElyesItem {
  /** 글 번호 (공개 id). 글을 다시 올리지 않는 한 바뀌지 않는다 */
  nt_idx2: string | number;
  /** 원문 링크용 암호화 id (같은 글이면 같은 값, 2026-12-20 확인) */
  nt_idx: string;
  nt_title: string;
  /** 게시일 "2026.12.18" */
  row_input_date?: string | null;
  nt_use_yn?: string | null;
  [key: string]: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseElyesList(json: unknown): Result<{ items: ElyesItem[]; totalPages: number }> {
  if (!isRecord(json) || !Array.isArray(json.recruitList)) {
    return err({ code: 'parse', source: 'elyes_list', message: '응답 형식이 바뀌었다 (recruitList 없음)' });
  }
  const items = json.recruitList.filter(
    (r): r is ElyesItem => isRecord(r) && !!cleanText(r.nt_idx2) && !!cleanText(r.nt_idx) && !!cleanText(r.nt_title) && r.nt_use_yn !== 'N',
  );
  const paging = isRecord(json.pagination) ? json.pagination : {};
  return ok({ items, totalPages: Number(paging.i_iTotalPageCnt) || 1 });
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function unescapeTitle(t: string): string {
  return t
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** "접수 현황" 글은 결과 안내라서 공고가 아니다 */
export function isElyesRecruit(title: string): boolean {
  return /모집/.test(title) && !/현황/.test(title);
}

/** 제목 끝의 "-->마감되었습니다", "------마감", "→ 마감되었습니다", "_마감되었습니다," */
const CLOSED_TAIL = /\s*(?:[-_→>~.\s]+|\s)마감(?:되었습니다)?[.,!]*\s*$/;

export interface ElyesTitle {
  complex: string | null;
  /** 마감 꼬리를 뗀 제목 */
  title: string;
  closed: boolean;
  /** 제목에 적힌 공고일 */
  announce: string | null;
  start: { date: string; time: string | null } | null;
  end: { date: string; time: string | null } | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const year4 = (y: string | undefined, fallback: number) => (!y ? fallback : y.length === 2 ? 2000 + Number(y) : Number(y));

function ymd(y: number, m: number, d: number): string | null {
  return parseDate(`${y}-${pad(m)}-${pad(d)}`);
}

// 날짜 한 개: "2026.08.08", "26.12.04", "'26. 12.18(금)", "12/18", "9/4"
const DATE = String.raw`[‘'’]?\s*(?:(\d{4}|\d{2})\s*\.\s*)?(\d{1,2})\s*[./]\s*(\d{1,2})(?!\d)\.?\s*(?:\([^)]*\))?`;
const RANGE = new RegExp(`${DATE}\\s*(?:(\\d{1,2})\\s*시)?\\s*~\\s*(?:${DATE})?\\s*(?:(\\d{1,2})\\s*시)?`);

/**
 * 제목에서 단지·접수 기간을 읽는다. 연도가 없으면 게시일의 연도(게시일보다 반년 넘게 앞이면 다음 해).
 * "(접수기간: 12/18~12/20)", "(모집기간 : 2026.08.08~2026.08.10)", "(접수일시: '26. 12.18(금) 10시~15시)", "(접수일 '26.12.15)", "(공고일 26.12.04)"
 */
export function parseElyesTitle(raw: string, posted: string | null): ElyesTitle {
  let title = unescapeTitle(raw);
  // "…(접수 마감.추후 재모집 공고 예정 없음.)"처럼 가운데 적힌 마감도 본다
  const closed = CLOSED_TAIL.test(title) || /접수\s*마감|마감되었습니다/.test(title);
  title = title.replace(CLOSED_TAIL, '').replace(/[-_→\s]+$/, '').trim();
  const complex = cleanText(/^\s*\[([^\]]+)\]/.exec(title)?.[1]?.trim());
  const baseYear = Number((posted ?? '').slice(0, 4)) || new Date().getUTCFullYear();
  const postedMonth = Number((posted ?? '').slice(5, 7)) || 0;
  const fix = (y: string | undefined, m: string, d: string) => {
    let yr = year4(y, baseYear);
    if (!y && postedMonth && postedMonth - Number(m) > 6) yr += 1;
    return ymd(yr, Number(m), Number(d));
  };
  const out: ElyesTitle = { complex, title, closed, announce: null, start: null, end: null };

  const ann = new RegExp(`공고일\\s*[:：]?\\s*${DATE}`).exec(title);
  if (ann) out.announce = fix(ann[1], ann[2]!, ann[3]!);

  const label = /(접수기간|모집기간|접수일시|접수일|신청기간)\s*[:：]?\s*/.exec(title);
  if (!label) return out;
  const rest = title.slice(label.index + label[0].length);
  const r = RANGE.exec(rest);
  if (r && r.index === 0) {
    const start = fix(r[1], r[2]!, r[3]!);
    const startHour = r[4];
    // "12.18(금) 10시~15시": 끝이 시각만이면 같은 날
    const endDate = r[6] ? fix(r[5] ?? r[1], r[6], r[7]!) : start;
    const endHour = r[8];
    if (start) {
      out.start = { date: start, time: startHour ? `${pad(Number(startHour))}:00` : null };
      out.end = endDate ? { date: endDate, time: endHour ? `${pad(Number(endHour))}:00` : null } : null;
    }
    return out;
  }
  const one = new RegExp(`^${DATE}`).exec(rest);
  if (one) {
    const d = fix(one[1], one[2]!, one[3]!);
    if (d) out.start = out.end = { date: d, time: null };
  }
  return out;
}

/** 단지 → 지역. 주소를 확인한 단지만 넣는다 (모르면 null) */
const COMPLEX_REGION: Array<[RegExp, string, string | null]> = [
  [/천호/, '서울특별시', '강동구'],
  [/가산/, '서울특별시', '금천구'],
  [/독산/, '서울특별시', '금천구'],
  [/염창/, '서울특별시', '강서구'],
  [/문래/, '서울특별시', '영등포구'],
  [/용산|원효/, '서울특별시', '용산구'],
  [/충정로/, '서울특별시', null],
  [/하단/, '부산광역시', '사하구'],
  [/사송/, '경상남도', '양산시'],
  [/신동탄/, '경기도', '화성시'],
];

export function elyesRegion(complex: string | null): { sido: string | null; sigungu: string | null } {
  const hit = complex ? COMPLEX_REGION.find(([re]) => re.test(complex)) : undefined;
  return { sido: hit?.[1] ?? null, sigungu: hit?.[2] ?? null };
}

function supplyType(title: string): string {
  if (/재임대/.test(title)) return '민간임대 재임대';
  if (/공실/.test(title)) return '민간임대 공실세대';
  if (/추가모집/.test(title)) return '민간임대 추가모집';
  return '민간임대';
}

const postedDate = (v: unknown) => parseDate(cleanText(v)?.replace(/\./g, '-'));
const dayBefore = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * 모집 글만 공고로 만든다. 제목에 접수 기간이 없으면 (예: "공실세대 모집공고 (공고일:'26.12.11)")
 * 게시일부터 열린 것으로 보고, 같은 단지의 새 모집 글이나 "접수 현황" 글이 올라오면 그 전날, 제목에 "마감"이 붙으면 게시일에 끝난 것으로 본다.
 */
export function normalizeElyes(items: ElyesItem[]): NoticePayload[] {
  const all = items.map((it) => {
    const posted = postedDate(it.row_input_date);
    return { it, posted, t: parseElyesTitle(unescapeTitle(it.nt_title), posted) };
  });
  const parsed = all.filter((x) => isElyesRecruit(x.t.title));

  const out = new Map<string, NoticePayload>();
  for (const { it, posted, t } of parsed) {
    const id = String(it.nt_idx2).trim();
    const announce = t.announce ?? posted;
    const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
    if (t.start) {
      rounds.push({
        kind: 'subscription',
        label: null,
        starts_at: kstStart(t.start.date, t.start.time),
        ends_at: kstEnd(t.end?.date ?? t.start.date, t.end?.time),
        raw_text: null,
      });
    } else if (announce) {
      // 같은 단지의 다음 글: 기간 없는 새 모집 글 또는 접수 현황 글
      const newer = all
        .filter((o) => o.t.complex && o.t.complex === t.complex && o.posted && o.posted > (posted ?? '') && (!o.t.start || !isElyesRecruit(o.t.title)))
        .map((o) => o.posted as string)
        .sort()[0];
      const end = t.closed ? (posted ?? announce) : newer ? dayBefore(newer) : null;
      rounds.push({
        kind: 'subscription',
        label: null,
        starts_at: kstStart(announce),
        ends_at: end ? kstEnd(end < announce ? announce : end) : null,
        raw_text: '제목에 접수 기간이 없어 원문(이미지)을 확인해야 한다',
      });
    }
    const region = elyesRegion(t.complex);
    const schedule = inferSchedule(t.title, !!t.start);
    const unit: UnitPayload = {
      source_unit_key: id,
      complex_name: t.complex ?? t.title,
      address: null,
      region_sido: region.sido,
      region_sigungu: region.sigungu,
      pnu: null,
      heating: null,
      total_households: null,
      supply_count: null,
      supply_unit: '세대',
      move_in_expected: null,
      min_deposit: null,
      min_monthly_rent: null,
      min_sale_price: null,
    };
    out.set(id, {
      source: 'elyes',
      source_notice_id: id,
      lh_pan_id: null,
      agency_name: '롯데 엘리스',
      title: t.title,
      category: 'rent',
      supply_type: supplyType(t.title),
      house_type: null,
      is_correction: /정정/.test(t.title),
      previous_source_notice_id: null,
      announce_date: announce,
      schedule_kind: schedule.kind,
      early_close_possible: schedule.earlyClose,
      region_sido: region.sido,
      region_sigungu: region.sigungu,
      detail_url: `${ELYES_VIEW_URL}${encodeURIComponent(it.nt_idx)}`,
      mobile_url: null,
      contact: null,
      price_deposit_min: null,
      price_rent_min: null,
      price_sale_min: null,
      supply_count_total: null,
      providers: ['elyes'],
      raw: { elyes: { nt_idx2: it.nt_idx2, nt_title: it.nt_title, row_input_date: it.row_input_date ?? null } },
      units: [unit],
      house_types: [],
      rounds: rounds.map((r, i) => ({ ...r, sort_order: i })),
      files: [],
    });
  }
  return [...out.values()];
}

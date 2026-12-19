// 서울 청년안심주택(soco.seoul.go.kr) 모집공고 게시판 어댑터. 목록 JSON(bbsListJson.json) 한 쪽 = 10건.
// zip9home SocoCollector·SocoParser를 옮기면서 보완:
//  - 접수 시각(10:00 ~ 23:00)까지 읽는다 (zip9home은 날짜만)
//  - 서류심사 발표·계약 일정도 회차로 저장한다
//  - 본문에 일정이 없으면 목록의 청약신청일(optn4)로 접수 시작일을 채운다
// 본문 HTML은 저장하지 않는다 (요약 값과 원문 링크만).
import { cleanText, inferSchedule, kstEnd, kstStart, parseDate } from './parse.ts';
import { err, ok, type NoticePayload, type Result, type RoundKind, type RoundPayload, type UnitPayload } from './types.ts';

export const SOCO_VIEW_URL = 'https://soco.seoul.go.kr/youth/bbs/BMSR00015/view.do?menuNo=400008&boardId=';

export interface SocoItem {
  boardId: number | string;
  nttSj: string;
  gubunCd?: string | null;
  optn1?: string | null; // 공고게시일
  optn3?: string | null; // 담당부서/사업자
  optn4?: string | null; // 청약신청일 (목록 표시값)
  content?: string | null;
  useAt?: string | null;
  delAt?: string | null;
  [key: string]: unknown;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseSocoList(json: unknown): Result<{ items: SocoItem[]; totalPages: number }> {
  if (!isRecord(json) || !Array.isArray(json.resultList)) {
    return err({ code: 'parse', source: 'soco_list', message: '응답 형식이 바뀌었다 (resultList 없음)' });
  }
  const items = json.resultList.filter(
    (r): r is SocoItem =>
      isRecord(r) && !!cleanText(r.boardId) && !!cleanText(r.nttSj) && r.useAt !== 'N' && r.delAt !== 'Y',
  );
  const paging = isRecord(json.pagingInfo) ? json.pagingInfo : {};
  return ok({ items, totalPages: Number(paging.totPage) || 1 });
}

/** gubunCd → 자치구. 가나다순 번호 (zip9home에서 559건 대조로 확인) */
export const SEOUL_GU = ['강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구', '동대문구', '동작구', '마포구',
  '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구', '용산구', '은평구', '종로구', '중구', '중랑구'];

export function guFromCode(code: unknown): string | null {
  const n = Number(cleanText(code));
  return Number.isInteger(n) && n >= 1 && n <= SEOUL_GU.length ? (SEOUL_GU[n - 1] as string) : null;
}

/** 글에 처음 나오는 서울 자치구 ("동작구 신혼부부…" → 동작구). 앞뒤가 한글이 아닐 때만 ("중구청"·"중구분" 오인 방지) */
export function seoulGuIn(text: string): string | null {
  let best: { gu: string; at: number } | null = null;
  for (const gu of SEOUL_GU) {
    const m = new RegExp(`(?<![가-힣])${gu}(?![가-힣])`).exec(text);
    if (m && (!best || m.index < best.at)) best = { gu, at: m.index };
  }
  return best?.gu ?? null;
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", lsquo: '‘', rsquo: '’', middot: '·' };

export function htmlText(html: unknown): string {
  const s = typeof html === 'string' ? html : '';
  return s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "■라벨 : 값" 조각들 */
export function bulletFields(text: string): Array<{ label: string; value: string }> {
  return text
    .split('■')
    .slice(1)
    .map((part) => {
      const i = part.search(/[:：]/);
      if (i < 0) return null;
      return { label: part.slice(0, i).replace(/\s+/g, ''), value: part.slice(i + 1).replace(/\[[^\]]*\]\s*$/, '').trim() };
    })
    .filter((f): f is { label: string; value: string } => f !== null && f.label.length > 0 && f.label.length <= 30);
}

const pad = (n: number) => String(n).padStart(2, '0');
const toYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

function isoDate(y: number, m: number, d: number): string | null {
  return parseDate(`${y}-${pad(m)}-${pad(d)}`);
}

function validTime(t: string | undefined): string | null {
  if (!t) return null;
  const [h, mi] = t.split(':').map(Number);
  return h !== undefined && mi !== undefined && h <= 23 && mi <= 59 ? `${pad(h)}:${pad(mi)}` : null;
}

export interface SocoRange {
  start: { date: string; time: string | null } | null;
  end: { date: string; time: string | null } | null;
}

const DATE_HEAD = /^[‘'’]?\s*(\d{4}|\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?\s*(?:\([^)]*\))?\s*(?:(\d{1,2}:\d{2}))?/;
const END_DATE = /^[‘'’]?\s*(?:(\d{4}|\d{2})\.\s*)?(\d{1,2})\.\s*(\d{1,2})\.?(?!\d)\s*(?:\([^)]*\))?\s*(?:(\d{1,2}:\d{2}))?/;

/**
 * "‘26. 12. 21. (월) 10:00 ~ 23:00", "‘26. 12. 21. (월) 00:00 ~ 12. 22. (화) 23:00",
 * "‘26. 12. 28. (월) ~ 27. 01. 04. (월) 10:00 ~ 16:00", "~ ‘26. 12. 27. (일) 23:00" 를 읽는다.
 * 끝 날짜에 연도가 없으면 시작 연도, 시작보다 앞이면 다음 해. 못 읽으면 null.
 */
export function parseSocoRange(value: string): SocoRange | null {
  let rest = value.trim();
  let start: SocoRange['start'] = null;
  const head = DATE_HEAD.exec(rest);
  if (head) {
    const date = isoDate(toYear(head[1] as string), Number(head[2]), Number(head[3]));
    if (!date) return null;
    start = { date, time: validTime(head[4]) };
    rest = rest.slice(head[0].length).trim();
  }
  let end: SocoRange['end'] = null;
  if (rest.startsWith('~')) {
    rest = rest.slice(1).trim();
    const e = END_DATE.exec(rest);
    if (e) {
      const baseYear = start ? Number(start.date.slice(0, 4)) : NaN;
      let y = e[1] ? toYear(e[1]) : baseYear;
      if (Number.isNaN(y)) return start ? { start, end: null } : null;
      let date = isoDate(y, Number(e[2]), Number(e[3]));
      if (date && !e[1] && start && date < start.date) date = isoDate((y += 1), Number(e[2]), Number(e[3]));
      // 원문 연도 오기 ("2026. 11. 30. ~ 2025. 12. 04."): 시작 연도로, 그래도 앞이면 다음 해로
      if (date && e[1] && start && date < start.date) {
        date = isoDate(baseYear, Number(e[2]), Number(e[3]));
        if (date && date < start.date) date = isoDate(baseYear + 1, Number(e[2]), Number(e[3]));
      }
      if (date) {
        // "~ 01. 04. (월) 10:00 ~ 16:00": 기간 뒤의 시각 쌍은 매일 운영 시간이다 → 시작 10:00, 끝 16:00
        const daily = e[4] ? /^\s*~\s*(\d{1,2}:\d{2})/.exec(rest.slice(e[0].length)) : null;
        if (daily && start && !start.time) {
          start = { ...start, time: validTime(e[4]) };
          end = { date, time: validTime(daily[1]) };
        } else end = { date, time: validTime(e[4]) };
      }
    } else {
      const t = /^(\d{1,2}:\d{2})/.exec(rest);
      if (t && start) end = { date: start.date, time: validTime(t[1]) };
    }
  }
  if (!start && !end) return null;
  if (start && end && end.date < start.date) return null;
  return { start, end };
}

function roundKind(label: string): RoundKind | null {
  if (/^청약(신청|접수)/.test(label)) return 'subscription';
  if (/서류심사대상자발표|서류제출대상자발표/.test(label)) return 'document_target_announce';
  if (/당첨자발표/.test(label)) return 'winner';
  if (/계약/.test(label)) return 'contract';
  if (/서류.*제출|사본제출|사본세출/.test(label)) return 'documents';
  return null;
}

export function socoRounds(fields: Array<{ label: string; value: string }>, listApplyDate: string | null): RoundPayload[] {
  const rounds: Omit<RoundPayload, 'sort_order'>[] = [];
  for (const f of fields) {
    const kind = roundKind(f.label);
    if (!kind || rounds.some((r) => r.kind === kind)) continue;
    const range = parseSocoRange(f.value);
    if (!range) continue;
    const startDate = range.start?.date ?? null;
    const endDate = range.end?.date ?? null;
    rounds.push({
      kind,
      label: null,
      starts_at: startDate ? kstStart(startDate, range.start?.time) : null,
      // 끝이 없으면 하루짜리로 본다 (예: "‘26. 12. 22. (화) 16:00" 발표)
      ends_at: endDate ? kstEnd(endDate, range.end?.time) : kind === 'subscription' && startDate ? kstEnd(startDate) : null,
      raw_text: f.value.slice(0, 120),
    });
  }
  if (!rounds.some((r) => r.kind === 'subscription') && listApplyDate) {
    rounds.unshift({ kind: 'subscription', label: null, starts_at: kstStart(listApplyDate), ends_at: null, raw_text: '목록 청약신청일' });
  }
  const order: RoundKind[] = ['subscription', 'document_target_announce', 'winner', 'documents', 'contract', 'other'];
  rounds.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return rounds.map((r, i) => ({ ...r, sort_order: i }));
}

/** "총 299세대 중 금회 추가모집 … 5세대" 처럼 이번 모집 세대수만. 단지 전체는 쓰지 않는다 */
export function socoUnits(text: string): number | null {
  const m = /금회[^■]{0,80}?(\d{1,4})\s*세대/.exec(text);
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? n : null;
}

export function normalizeSoco(items: SocoItem[]): NoticePayload[] {
  const out = new Map<string, NoticePayload>();
  for (const it of items) {
    const id = String(it.boardId).trim();
    const title = cleanText(it.nttSj) ?? '';
    const text = htmlText(it.content);
    const fields = bulletFields(text);
    const field = (re: RegExp) => fields.find((f) => re.test(f.label))?.value ?? null;

    const location = field(/^주택위치$/);
    const address = location ? location.replace(/\s*\(.*$/, '').trim() || null : null;
    const gu = /(?:서울특별시|서울시|서울)\s+(\S+?구)(?=\s|$)/.exec(location ?? '')?.[1] ?? guFromCode(it.gubunCd);
    const complexRaw = field(/^단지명$/);
    const complex = complexRaw && complexRaw.length <= 100 ? complexRaw : null;
    const prefix = /^\s*\[([^\]]+)\]/.exec(title)?.[1]?.trim() ?? null;
    const stage = /추가모집/.test(title) ? '추가모집' : /최초모집/.test(title) ? '최초모집' : null;
    const rounds = socoRounds(fields, parseDate(it.optn4));
    const schedule = inferSchedule(title, rounds.some((r) => r.kind === 'subscription'));
    const supply = socoUnits(text);
    const unit: UnitPayload = {
      source_unit_key: id,
      complex_name: complex,
      address,
      region_sido: '서울특별시',
      region_sigungu: gu,
      pnu: null,
      heating: null,
      total_households: null,
      supply_count: supply,
      supply_unit: '세대',
      move_in_expected: null,
      min_deposit: null,
      min_monthly_rent: null,
      min_sale_price: null,
    };
    // 본문(content)은 저장하지 않는다
    const { content: _content, imageReplcTextCn: _alt, ...rawRow } = it;
    out.set(id, {
      source: 'seoul_youth',
      source_notice_id: id,
      lh_pan_id: null,
      agency_name: cleanText(it.optn3) ?? '서울시 청년안심주택',
      title,
      category: 'rent',
      supply_type: prefix && stage ? `${prefix} ${stage}` : prefix ?? stage,
      house_type: '청년안심주택',
      is_correction: /^\s*\[?정정/.test(title) || /정정공고/.test(title),
      previous_source_notice_id: null,
      announce_date: parseDate(it.optn1),
      schedule_kind: schedule.kind,
      early_close_possible: schedule.earlyClose,
      region_sido: '서울특별시',
      region_sigungu: gu,
      detail_url: SOCO_VIEW_URL + encodeURIComponent(id),
      mobile_url: null,
      contact: null,
      price_deposit_min: null,
      price_rent_min: null,
      price_sale_min: null,
      supply_count_total: supply,
      providers: ['soco'],
      raw: { soco: rawRow },
      units: [unit],
      house_types: [],
      rounds,
      files: [],
    });
  }
  return [...out.values()];
}

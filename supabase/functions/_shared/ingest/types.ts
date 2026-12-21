// 수집 파이프라인 공용 타입. Deno(Edge Function)와 Node(Jest) 양쪽에서 쓰므로 런타임 전용 API를 쓰지 않는다.
// *Payload 타입은 DB 컬럼명(snake_case)과 같다. ingest_upsert_notice(jsonb) RPC에 그대로 넘긴다.
import type { EligibilityPayload } from '../eligibility/types.ts';

export type Result<T, E = IngestError> = { ok: true; value: T } | { ok: false; error: E };

export type IngestErrorCode = 'http' | 'network' | 'timeout' | 'api' | 'parse';

export interface IngestError {
  code: IngestErrorCode;
  message: string;
  source?: string;
  status?: number;
}

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = (error: IngestError): Result<never> => ({ ok: false, error });

export type NoticeSource = 'myhome' | 'lh' | 'applyhome' | 'seoul_youth' | 'gh' | 'sh' | 'elyes' | 'locorp';
export type NoticeCategory = 'rent' | 'sale';
export type ScheduleKind = 'fixed' | 'rolling' | 'until_notice' | 'tbd';
export type RoundKind = 'subscription' | 'document_target_announce' | 'documents' | 'winner' | 'contract' | 'other';
export type FileKind = 'pdf' | 'hwp' | 'image' | 'other';
/** 어떤 API 응답으로 채웠는지. 덜 완전한 데이터가 더 완전한 데이터를 덮어쓰지 않게 하는 데 쓴다. */
export type Provider = 'myhome' | 'lh_list' | 'lh_detail' | 'lh_supply' | 'applyhome' | 'soco' | 'gh_list' | 'gh_detail' | 'sh_list' | 'sh_detail' | 'elyes' | 'locorp' | 'locorp_detail' | 'locorp_pdf' | 'elyes_ocr';

export interface UnitPayload {
  source_unit_key: string;
  complex_name: string | null;
  address: string | null;
  region_sido: string | null;
  region_sigungu: string | null;
  pnu: string | null;
  heating: string | null;
  total_households: number | null;
  supply_count: number | null;
  supply_unit: string | null;
  move_in_expected: string | null;
  min_deposit: number | null;
  min_monthly_rent: number | null;
  min_sale_price: number | null;
}

export interface HouseTypePayload {
  /** 같은 공고의 UnitPayload.source_unit_key. 없으면 null */
  unit_key: string | null;
  house_type_name: string;
  exclusive_area: number | null;
  supply_area: number | null;
  households: number | null;
  supply_households: number | null;
  deposit: number | null;
  monthly_rent: number | null;
  sale_price: number | null;
  amount_note: string | null;
}

export interface RoundPayload {
  kind: RoundKind;
  label: string | null;
  /** ISO 8601, +09:00 */
  starts_at: string | null;
  ends_at: string | null;
  raw_text: string | null;
  sort_order: number;
}

export interface FilePayload {
  kind: FileKind;
  name: string | null;
  url: string;
  /** 여러 단지 공고에서 이 파일이 속한 단지 이름 (회차 label·단지 complex_name과 같다). 공통 파일은 없음 */
  group_label?: string | null;
}

export interface NoticePayload {
  source: NoticeSource;
  source_notice_id: string;
  lh_pan_id: string | null;
  agency_name: string;
  title: string;
  category: NoticeCategory;
  supply_type: string | null;
  house_type: string | null;
  is_correction: boolean;
  /** 정정 전 공고의 저장 키 `source:source_notice_id` (예: `lh:0000061220`). DB에 없으면 RPC가 null로 둔다 */
  previous_source_notice_id: string | null;
  announce_date: string | null;
  schedule_kind: ScheduleKind;
  early_close_possible: boolean;
  region_sido: string | null;
  region_sigungu: string | null;
  detail_url: string | null;
  mobile_url: string | null;
  contact: string | null;
  price_deposit_min: number | null;
  price_rent_min: number | null;
  price_sale_min: number | null;
  supply_count_total: number | null;
  providers: Provider[];
  raw: Record<string, unknown>;
  units: UnitPayload[];
  house_types: HouseTypePayload[];
  rounds: RoundPayload[];
  files: FilePayload[];
  /** 공고 하나에 시군구가 여럿일 때(매입임대 공급 지역 등) 그 시군구들. 하나뿐이면 region_sigungu에 넣고 비운다 */
  region_areas?: string[];
  /** 자격 조건(공고 × 계층). 없으면 파이프라인이 유형 기준으로 채운다. 저장은 ingest_set_eligibility RPC가 따로 한다 */
  eligibility?: EligibilityPayload[];
}

export type UpsertStatus = 'inserted' | 'updated' | 'unchanged' | 'skipped_less_complete';

/** 구조화 로그. 인증키·URL 쿼리·개인정보를 넣지 않는다. */
export interface LogEvent {
  level: 'info' | 'warn' | 'error';
  event: string;
  [key: string]: unknown;
}
export type Logger = (e: LogEvent) => void;

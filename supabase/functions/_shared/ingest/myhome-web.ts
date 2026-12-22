// 마이홈포털 공고 상세 화면 → 주택형별 금액. LH API가 주택형 금액을 "공고문 참조"로만 줄 때 채운다.
// 화면 하나에 공고의 모든 단지·주택형이 들어 있다(suplyList.push). 숫자·단지·주택형 이름만 쓰고 화면은 저장하지 않는다.
export interface WebAmountRow {
  /** 공고 안 단지 순번 (마이홈 API houseSn) */
  house_sn: number;
  name: string;
  area: number | null;
  deposit: number | null;
  rent: number | null;
  sale: number | null;
  households: number | null;
}

const PUSH = /suplyList\.push\(\{([\s\S]*?)\}\)/g;
const FIELD = /(\w+)\s*:\s*"([^"]*)"/g;

/** 0과 빈 값은 "모름"이다 (장기전세 월세 0 포함) */
function positive(s: string | undefined): number | null {
  const n = Number((s ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** pblancId가 다른 줄과 금액이 하나도 없는 줄은 버린다 */
export function parseMyhomeAmounts(html: string, pblancId: string): WebAmountRow[] {
  const rows: WebAmountRow[] = [];
  const seen = new Set<string>();
  for (const [, body = ''] of html.matchAll(PUSH)) {
    const f = Object.fromEntries([...body.matchAll(FIELD)].map(([, k, v]) => [k, v])) as Record<string, string | undefined>;
    if (f.pblancId !== pblancId) continue;
    const row: WebAmountRow = {
      house_sn: Number(f.houseSn) || 0,
      name: (f.styleNm ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
      area: positive(f.prvuseAr),
      deposit: positive(f.rentGtn),
      rent: positive(f.mtRntchrg),
      sale: positive(f.sumPrice),
      households: positive(f.sumSuplyCo),
    };
    if (row.deposit === null && row.rent === null && row.sale === null) continue;
    const key = JSON.stringify(row);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
}

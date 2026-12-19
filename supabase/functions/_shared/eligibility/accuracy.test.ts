// 정답셋 20건(labels.json, 규칙을 만들 때 본 공고)과 검증셋 8건(labels-holdout.json, 규칙을 만든 뒤 처음 본 공고)의 정확도.
// 항목별로 맞힌 비율을 낸다. 정답셋은 90%, 검증셋은 80% 이상을 요구한다.
import { parseShDetail, shHouseType } from '../ingest/sh.ts';
import { loadTextFixture } from '../ingest/testing.ts';
import { extractEligibility } from './extract.ts';
import type { EligibilityPayload, TargetGroup } from './types.ts';

interface Label {
  id: string;
  file: string;
  title: string;
  house_type: string | null;
  expect: Partial<{
    groups: Partial<Record<TargetGroup, boolean>>;
    age_min: number | null;
    age_max: number | null;
    income_pct: number | null;
    income_basis: string | null;
    asset_limit: number | null;
    car_asset_limit: number | null;
    homeless: boolean;
    marriage_years_max: number | null;
    residence: string | null;
  }>;
}

const load = (file: string) => (JSON.parse(loadTextFixture(`eligibility/${file}`)) as { notices: Label[] }).notices;
const labels = load('labels.json');
const holdout = load('labels-holdout.json');

function textOf(l: Label): string {
  const raw = loadTextFixture(`eligibility/${l.file}`);
  return l.file.endsWith('.html') ? parseShDetail(raw).text : raw;
}

/** 공고 단위 값: 청년 줄 → 값이 있는 첫 줄 순으로 본다 */
function noticeView(rows: EligibilityPayload[]) {
  const pick = <K extends keyof EligibilityPayload>(k: K) =>
    (rows.find((r) => r.target_group === 'youth' && r[k] !== null) ?? rows.find((r) => r[k] !== null))?.[k] ?? null;
  const youth = rows.find((r) => r.target_group === 'youth');
  return {
    groups: Object.fromEntries((['student', 'youth', 'newlywed'] as const).map((g) => [g, rows.some((r) => r.target_group === g)])),
    age_min: youth?.age_min ?? null,
    age_max: youth?.age_max ?? null,
    income_pct: pick('income_limit_pct'),
    income_basis: pick('income_basis'),
    asset_limit: pick('asset_limit'),
    car_asset_limit: pick('car_asset_limit'),
    homeless: rows.some((r) => r.homeless_required === true),
    marriage_years_max: rows.find((r) => r.target_group === 'newlywed')?.marriage_years_max ?? null,
    residence: (pick('residence_region_required') as string[] | null)?.[0] ?? null,
  } as Record<string, unknown> & { groups: Record<string, boolean> };
}

const score = (set: Label[]) => set.map((l) => {
  const rows = extractEligibility({ title: l.title, houseType: l.house_type ?? shHouseType(l.title), text: textOf(l), source: l.file.endsWith('.txt') ? 'pdf' : 'text' });
  const got = noticeView(rows);
  const checks: Array<{ field: string; ok: boolean; want: unknown; got: unknown }> = [];
  for (const [field, want] of Object.entries(l.expect)) {
    if (field === 'groups') {
      for (const [g, w] of Object.entries(want as Record<string, boolean>)) {
        checks.push({ field: `groups.${g}`, ok: got.groups[g] === w, want: w, got: got.groups[g] });
      }
    } else {
      checks.push({ field, ok: got[field] === want, want, got: got[field] });
    }
  }
  return { id: l.id, rows, checks };
});

function report(name: string, results: ReturnType<typeof score>): number {
  const all = results.flatMap((r) => r.checks);
  const ok = all.filter((c) => c.ok).length;
  const misses = results.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => `${r.id} ${c.field}: 정답 ${String(c.want)}, 추출 ${String(c.got)}`));
  console.log(`${name} 자격 추출 정확도 ${ok}/${all.length} (${((ok / all.length) * 100).toFixed(1)}%)\n${misses.join('\n')}`);
  return ok / all.length;
}

const results = score(labels);
const holdoutResults = score(holdout);

describe('정답셋 정확도', () => {
  it('20건', () => expect(labels).toHaveLength(20));

  it('정답셋 90% 이상', () => expect(report('정답셋', results)).toBeGreaterThanOrEqual(0.9));

  it('검증셋 8건 80% 이상', () => {
    expect(holdout).toHaveLength(8);
    expect(report('검증셋', holdoutResults)).toBeGreaterThanOrEqual(0.8);
  });

  it('공고마다 한 줄 이상, 확신도 0~1', () => {
    for (const r of [...results, ...holdoutResults]) {
      expect(r.rows.length).toBeGreaterThan(0);
      for (const row of r.rows) {
        expect(row.parse_confidence).toBeGreaterThanOrEqual(0);
        expect(row.parse_confidence).toBeLessThanOrEqual(1);
      }
    }
  });
});

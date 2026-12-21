// 여러 단지를 한 공고로 모집할 때(LH "부천시 행복주택"처럼) 회차·주택형·첨부를 단지별로 나눈다.
// 단지 이름은 수집 단계에서 회차 label, 단지 complex_name(없으면 source_unit_key), 첨부 group_label에 같은 값으로 들어온다.

export interface GroupUnit {
  id: string;
  source_unit_key: string;
  complex_name: string | null;
  region_sigungu?: string | null;
  supply_count?: number | null;
}

interface Labeled {
  label: string | null;
}
interface UnitOwned {
  unit_id: string | null;
}
interface Grouped {
  group_label: string | null;
}

export interface NoticeGroup<R, H, F> {
  /** 단지 이름 (회차 label과 같다) */
  name: string;
  unit: GroupUnit;
  rounds: R[];
  houseTypes: H[];
  files: F[];
}

export interface NoticeGroups<R, H, F> {
  groups: NoticeGroup<R, H, F>[];
  /** 어느 단지에도 속하지 않는 회차(label 없음 등)·첨부(공통 공고문) */
  commonRounds: R[];
  commonFiles: F[];
}

/**
 * 단지가 둘 이상이고, 회차나 첨부가 단지 이름으로 나뉘어 있을 때만 묶는다. 아니면 null (한 덩어리로 보여 준다).
 * 단지 순서는 수집 순서를 따른다.
 */
export function groupNotice<R extends Labeled, H extends UnitOwned, F extends Grouped>(input: {
  units: readonly GroupUnit[];
  rounds: readonly R[];
  houseTypes: readonly H[];
  files: readonly F[];
}): NoticeGroups<R, H, F> | null {
  const named = input.units.map((unit) => ({ unit, name: (unit.complex_name ?? unit.source_unit_key).trim() })).filter((u) => u.name);
  if (named.length < 2) return null;
  const names = new Set(named.map((u) => u.name));
  const split = input.rounds.some((r) => r.label !== null && names.has(r.label)) || input.files.some((f) => f.group_label !== null && names.has(f.group_label));
  if (!split) return null;

  const groups = named.map(({ unit, name }) => ({
    name,
    unit,
    rounds: input.rounds.filter((r) => r.label === name),
    houseTypes: input.houseTypes.filter((h) => h.unit_id === unit.id),
    files: input.files.filter((f) => f.group_label === name),
  }));
  return {
    groups,
    commonRounds: input.rounds.filter((r) => r.label === null || !names.has(r.label)),
    commonFiles: input.files.filter((f) => f.group_label === null || !names.has(f.group_label)),
  };
}

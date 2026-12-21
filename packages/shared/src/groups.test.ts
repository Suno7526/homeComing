import { groupNotice } from './groups';

const unit = (id: string, name: string | null, key = name ?? id) => ({ id, source_unit_key: key, complex_name: name });
const round = (label: string | null, kind = 'subscription') => ({ label, kind });
const file = (name: string, group_label: string | null = null) => ({ name, group_label });

describe('groupNotice', () => {
  it('단지 이름으로 회차·주택형·첨부를 나누고, 나머지는 공통으로 둔다', () => {
    const g = groupNotice({
      units: [unit('u1', '부천상동 행복주택'), unit('u2', '부천옥길 행복주택')],
      rounds: [round('부천상동 행복주택'), round('부천상동 행복주택', 'winner'), round('부천옥길 행복주택'), round(null, 'other')],
      houseTypes: [
        { unit_id: 'u1', name: '16' },
        { unit_id: 'u2', name: '36' },
        { unit_id: null, name: '미상' },
      ],
      files: [file('공고문.pdf'), file('상동 배치도.jpg', '부천상동 행복주택'), file('옥길 평면.jpg', '부천옥길 행복주택')],
    });
    expect(g?.groups.map((x) => [x.name, x.rounds.length, x.houseTypes.length, x.files.length])).toEqual([
      ['부천상동 행복주택', 2, 1, 1],
      ['부천옥길 행복주택', 1, 1, 1],
    ]);
    expect(g?.commonRounds).toEqual([round(null, 'other')]);
    expect(g?.commonFiles).toEqual([file('공고문.pdf')]);
  });

  it('단지가 하나거나, 회차·첨부가 단지로 나뉘지 않았으면 null', () => {
    expect(groupNotice({ units: [unit('u1', 'A')], rounds: [round('A')], houseTypes: [], files: [] })).toBeNull();
    expect(groupNotice({ units: [unit('u1', 'A'), unit('u2', 'B')], rounds: [round('1회차'), round('2회차')], houseTypes: [], files: [] })).toBeNull();
  });

  it('단지 이름이 없으면 source_unit_key로 맞춘다', () => {
    const g = groupNotice({ units: [unit('u1', null, 'K1'), unit('u2', null, 'K2')], rounds: [round('K1'), round('K2')], houseTypes: [], files: [] });
    expect(g?.groups.map((x) => x.name)).toEqual(['K1', 'K2']);
  });
});

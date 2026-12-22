import { pairUnits, mergeNotices } from './merge.ts';
import { contentHash, stableStringify } from './hash.ts';
import { normalizeLh, parseLhBlocks, parseLhList, type LhListItem } from './lh.ts';
import { normalizeMyhome, parseMyhomeResponse } from './myhome.ts';
import { loadFixture } from './testing.ts';
import type { NoticePayload } from './types.ts';

const rentItems = (() => {
  const r = parseMyhomeResponse(loadFixture('myhome-rent'));
  if (!r.ok) throw new Error('fixture');
  return r.value.items;
})();
const lhItems = (() => {
  const r = parseLhList(loadFixture('lh-list'));
  if (!r.ok) throw new Error('fixture');
  return r.value.items;
})();
const myhome = normalizeMyhome(rentItems, 'rent');
const overlapPan = lhItems.map((i) => i.PAN_ID).find((id) => myhome.some((m) => m.lh_pan_id === id)) as string;
const lhItem = lhItems.find((i) => i.PAN_ID === overlapPan) as LhListItem;
const myNotice = myhome.find((m) => m.lh_pan_id === overlapPan) as NoticePayload;

describe('mergeNotices', () => {
  it('같은 LH 공고는 하나로 합친다', () => {
    const merged = mergeNotices([normalizeLh(lhItem, null, null)], myhome);
    expect(merged.filter((n) => n.lh_pan_id === overlapPan)).toHaveLength(1);
    expect(merged).toHaveLength(myhome.length);
  });

  it('LH 목록만 있을 때 마이홈의 일정·단지·금액으로 채운다', () => {
    const [n] = mergeNotices([normalizeLh(lhItem, null, null)], [myNotice]);
    expect(n?.providers).toEqual(['lh_list', 'myhome']);
    expect(n?.rounds).toEqual(myNotice.rounds);
    expect(n?.units).toEqual(myNotice.units);
    expect(n?.schedule_kind).toBe(myNotice.schedule_kind);
    expect(n?.price_deposit_min).toBe(myNotice.price_deposit_min);
    expect(n?.title).toBe(lhItem.PAN_NM);
    expect(n?.raw).toHaveProperty('lh');
    expect(n?.raw).toHaveProperty('myhome');
  });

  it('LH 상세 일정이 있으면 LH 일정을 그대로 쓴다', () => {
    const detail = parseLhBlocks(loadFixture('lh-detail'), 'lh_detail');
    if (!detail.ok) throw new Error('fixture');
    const lh = normalizeLh(lhItem, detail.value, null);
    const [n] = mergeNotices([lh], [myNotice]);
    expect(n?.rounds).toEqual(lh.rounds);
    expect(n?.providers).toEqual(['lh_list', 'lh_detail', 'myhome']);
  });

  it('같은 단지명이면 마이홈의 PNU·최소 금액으로 빈 칸을 채운다', () => {
    const unit = { ...myNotice.units[0]!, pnu: null, min_deposit: null, heating: null };
    const lh: NoticePayload = { ...normalizeLh(lhItem, null, null), units: [unit] };
    const [n] = mergeNotices([lh], [myNotice]);
    expect(n?.units[0]?.pnu).toBe(myNotice.units[0]?.pnu);
    expect(n?.units[0]?.min_deposit).toBe(myNotice.units[0]?.min_deposit);
  });

  it('마이홈에 같은 키가 둘이면 최근 공고(정정 우선)를 남긴다', () => {
    const older = { ...myNotice, announce_date: '2026-01-01', title: 'old' };
    const newer = { ...myNotice, announce_date: '2026-12-01', title: 'new' };
    expect(mergeNotices([], [newer, older]).map((n) => n.title)).toEqual(['new']);
    expect(mergeNotices([], [older, newer]).map((n) => n.title)).toEqual(['new']);
  });

  it('LH 목록이 공고유형별 조회에서 겹쳐도 하나만 남긴다', () => {
    const lh = normalizeLh(lhItem, null, null);
    expect(mergeNotices([lh, lh], [])).toHaveLength(1);
  });

  it('LH 쪽에 없는 마이홈 공고는 그대로 둔다', () => {
    const other = myhome.find((m) => m.source === 'myhome') as NoticePayload;
    expect(mergeNotices([], [other])).toEqual([other]);
  });
});

describe('정정공고 연결', () => {
  const lhBase = normalizeLh(lhItem, null, null);
  const notice = (id: string, title: string, announce: string, correction: boolean): NoticePayload => ({
    ...lhBase,
    source_notice_id: id,
    lh_pan_id: id,
    title,
    announce_date: announce,
    is_correction: correction,
    previous_source_notice_id: null,
    raw: {},
  });

  it('마이홈 beforePblancId를 저장 키로 바꾼다', () => {
    const merged = mergeNotices([], myhome);
    const correction = merged.find((n) => n.source_notice_id === '2015122300021224');
    expect(correction?.previous_source_notice_id).toBe('lh:2015122300021192');
  });

  it('LH 정정공고는 [정정공고]를 뺀 제목이 같은 원공고에 연결한다', () => {
    const orig = notice('0000061220', '시흥거모 A-10블록 공공분양주택 입주자모집공고', '2026-12-11', false);
    const fix = notice('0000061230', '[정정공고]시흥거모 A-10블록 공공분양주택 입주자모집공고', '2026-12-14', true);
    const other = notice('0000069999', '다른 공고', '2026-12-01', false);
    const merged = mergeNotices([fix, other, orig], []);
    expect(merged.find((n) => n.source_notice_id === '0000061230')?.previous_source_notice_id).toBe('lh:0000061220');
    expect(merged.find((n) => n.source_notice_id === '0000061220')?.previous_source_notice_id).toBeNull();
  });

  it('[정정공고]가 두 번 붙은 재정정도 원공고에 연결한다', () => {
    const orig = notice('X1', '2026 하남시 장기전세 예비입주자 모집공고', '2026-12-01', false);
    const fix = notice('X3', '[정정공고][정정공고]2026 하남시 장기전세 예비입주자 모집공고', '2026-12-09', true);
    expect(mergeNotices([fix, orig], []).find((n) => n.source_notice_id === 'X3')?.previous_source_notice_id).toBe('lh:X1');
  });

  it('원공고를 정정공고보다 먼저 저장하도록 앞에 둔다', () => {
    const orig = notice('A', '공고', '2026-12-01', false);
    const fix = notice('B', '[정정공고] 공고', '2026-12-02', true);
    expect(mergeNotices([fix, orig], []).map((n) => n.source_notice_id)).toEqual(['A', 'B']);
  });
});

describe('contentHash', () => {
  it('키 순서와 무관하다', () => {
    expect(stableStringify({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(stableStringify({ a: [{ c: 3, d: 2 }], b: 1 }));
  });

  it('raw가 달라도 같은 해시, 내용이 다르면 다른 해시', async () => {
    const a = await contentHash(myNotice);
    const b = await contentHash({ ...myNotice, raw: { other: true } });
    const c = await contentHash({ ...myNotice, title: `${myNotice.title}!` });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });
});


describe('LH·마이홈 단지 짝짓기', () => {
  const names = (...xs: string[]) => xs.map((complex_name) => ({ complex_name }));
  it('이름을 조금 다르게 적어도 같은 단지를 찾는다', () => {
    expect(pairUnits(names('서울공릉 행복주택', '서울양원 S1BL 행복주택'), names('서울양원S1BL', '서울공릉'))).toEqual([1, 0]);
    expect(pairUnits(names('광주우산 행복주택', '광주하남 행복주택', '영광단주 행복주택'), names('광주하남', '광주우산', '영광단주'))).toEqual([1, 0, 2]);
    expect(pairUnits(names('양산 물금LH천년나무', '양산사송 H-1BL 행복주택'), names('양산물금2 H-1BL', '양산사송 H-1BL'))).toEqual([0, 1]);
  });

  it('마지막 하나씩 남으면 짝, 수가 다르고 닮지 않으면 모름', () => {
    expect(pairUnits(names('광주첨단 창업지원주택'), names('광주첨단 H-1BL'))).toEqual([0]);
    expect(pairUnits(names('가나 행복주택', '다라 행복주택'), names('마바'))).toEqual([null, null]);
  });

  it('똑같이 닮은 후보가 둘이면 고르지 않는다', () => {
    expect(pairUnits(names('과천주암 행복주택'), names('과천주암 C1BL', '과천주암 C2BL'))).toEqual([null]);
  });
});

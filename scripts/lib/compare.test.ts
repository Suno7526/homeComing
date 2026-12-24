import { compareDates, compareNumbers, hasNumber, pageText, receptionPeriods, sanity } from './compare';

describe('데이터 진위 비교', () => {
  it('접수기간만 읽고 서류접수·운영기간은 뺀다', () => {
    const t = '접수기간 : 2027.01.05 ~ 2027.01.08 서류제출대상자 발표일 : 2027.01.18 서류접수기간 : 2027.01.18 ~ 2027.01.22 운영기간 : 2026.12.15 ~ 2027.01.08';
    expect(receptionPeriods(t)).toEqual([{ start: '2027-01-05', end: '2027-01-08' }]);
  });
  it('단지마다 기간이 다르면 가장 이른 시작과 가장 늦은 끝에 맞춘다', () => {
    const t = '접수기간 : 2027.01.05 ~ 2027.01.06 접수기간 : 2027.01.07 ~ 2027.01.08';
    expect(compareDates(t, '2027-01-05T01:00:00Z', '2027-01-08T07:10:00Z').map((f) => f.verdict)).toEqual(['match', 'match']);
    expect(compareDates(t, '2027-01-04T01:00:00Z', null)).toEqual([{ field: '접수 시작', verdict: 'mismatch', ours: '2027-01-04', source: '2027-01-05' }]);
  });
  it('안내 글에 따로 적은 단지별 접수일도 근거로 본다', () => {
    const t = "접수기간 : 2026.12.30 ~ 2026.12.30 당첨자발표일 : - 신청접수일 : 가마을('26.12.29 화) 나마을('26.12.30 수)";
    expect(compareDates(t, '2026-12-28T15:00:00Z', '2026-12-30T14:59:59Z').map((f) => f.verdict)).toEqual(['match', 'match']);
  });
  it('자정 직전(UTC 전날 15시)은 한국 날짜로 본다', () => {
    expect(compareDates('2026. 12. 28.', '2026-12-27T15:00:00Z', null)[0]?.verdict).toBe('match');
  });
  it('끝 날짜에 연도를 생략한 기간도 읽는다', () => {
    expect(compareDates('인터넷 : 2027. 1. 11.( 월 ) 10:00 ~ 1. 13.( 수 ) 17:00', null, '2027-01-13T08:00:00Z')[0]?.verdict).toBe('match');
  });
  it('다른 수의 일부는 같은 수가 아니다', () => {
    expect(hasNumber('보증금 113,260,000', 13_260_000)).toBe(false);
    expect(hasNumber('보증금 13,260,000원', 13_260_000)).toBe(true);
    expect(hasNumber('26.44 4', 26.44)).toBe(true);
    expect(hasNumber('26.445', 26.44)).toBe(false);
  });
  it('일부만 원문에 있으면 불일치, 하나도 없으면 원문에 없는 값', () => {
    expect(compareNumbers('면적', '26.44 44.78', [26.44, 44.78])?.verdict).toBe('match');
    expect(compareNumbers('면적', '26.44', [26.44, 44.78])?.verdict).toBe('mismatch');
    expect(compareNumbers('면적', '없음', [26.44])?.verdict).toBe('absent');
    expect(compareNumbers('면적', '', [null])).toBeNull();
  });
  it('화면에 안 보이는 글자는 근거로 쓰지 않는다', () => {
    expect(pageText('<p>가</p><!-- 13,000 --><script>var a=13000</script>').trim()).toBe('가');
  });
  it('원문 없이도 틀린 값을 찾는다', () => {
    const ok = { announce_date: '2026-12-15', subscription_starts_at: '2027-01-05T01:00:00Z', subscription_ends_at: '2027-01-08T07:00:00Z', deposit_min: 13_260_000, deposit_max: null, rent_min: 66_300, rent_max: null, sale_min: null, area_min: 21.9, area_max: 44, supply_count_total: 77, region_sido: '경상북도' };
    expect(sanity(ok)).toEqual([]);
    expect(sanity({ ...ok, subscription_ends_at: '2027-01-01T00:00:00Z', deposit_min: 1326, supply_count_total: 0 })).toHaveLength(3);
  });
});

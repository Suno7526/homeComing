import { demandSigungu, lhPageParams, parseLhDemand, runLhDemand, type LhDemandRow } from './lh-demand.ts';
import { err, ok } from './types.ts';

// 화면 구조는 실제 그대로 (2026-12-24), 집 이름과 숫자는 지어낸 예시
const tr = (city: string, info: string, a: string, b: string, n: string) =>
  `<tr><td>${city}</td><td class="al" data-th-code="1">${info}</td><td class="mBtn"><a>지도 <i></i></a></td><td class="mBtn"><a>홍보물</a></td><td data-th-code="2">${a}</td><td data-th-code="3">${b}</td><td data-th-code="4">${n}</td><td data-th-code="5">청약신청마감</td></tr>`;
const table = (rows: string, extra = '') =>
  `<table><tr><th>지자체명</th><th colspan="3">주택정보</th>${extra}<th>공급호수</th><th>모집인원</th><th>신청건수</th><th rowspan="2">인터넷청약</th></tr><tr><th colspan="4">합계</th><td>9</td><td>27</td><td>1,300</td></tr>${rows}</table>`;
const page = [
  '<table><tr><th></th><th>공급호수</th><th>모집인원</th><th>신청건수</th></tr></table>',
  table(tr('', '다른 모양 표', '1', '1', '1'), '<th>전용여부</th>'),
  table(tr('서울특별시 광진구', '광진중곡동(가나빌)', '2', '6', '1,293') + tr('', '부산 금정구', '7', '21', '7')),
  table(tr('서울특별시 광진구', '광진중곡동(가나빌)', '2', '6', '1,293')),
].join('\n');

describe('LH 매입임대 신청 현황', () => {
  it('같은 표가 여러 번 있어도 하나만, 합계 줄은 빼고 읽는다', () => {
    expect(parseLhDemand(page)).toEqual([
      { sigungu: '광진구', complex: '광진중곡동(가나빌)', supply: 6, requests: 1293 },
      { sigungu: '금정구', complex: null, supply: 21, requests: 7 },
    ]);
  });
  it('표가 없으면 null', () => {
    expect(parseLhDemand('<html>오류</html>')).toBeNull();
  });
  it('시군구: 붙여 쓴 시도, 시+구, 괄호', () => {
    expect(['부산해운대구', '경남 창원시(마산합포구)', '경상남도 창원시', '청년매입임대(청주시 서원구)_20261215 공고', '경기도 광주시', '대구광역시 달서구', '경남 창원시(공동거주형)', '가나빌'].map(demandSigungu)).toEqual([
      '해운대구', '창원시 마산합포구', '창원시', '청주시 서원구', '광주시', '달서구', '창원시', null,
    ]);
  });
  it('공고 이름만 적힌 줄은 집 이름을 비운다', () => {
    const rows = parseLhDemand(table(tr('충청북도 청주시', '신혼신생아매입임대Ⅱ(전세형)(청주시 서원구)_20261215 공고', '6', '18', '0')));
    expect(rows).toEqual([{ sigungu: '청주시 서원구', complex: null, supply: 18, requests: 0 }]);
  });
  it('서울은 이름 앞의 자치구를, 시 단위 표는 괄호 속 구를 읽는다', () => {
    const one = (city: string, info: string, sido: string | null) => parseLhDemand(table(tr(city, info, '1', '3', '9')), sido)?.[0];
    expect(one('', '종로관철동(가나스테이)', '서울특별시')).toMatchObject({ sigungu: '종로구', complex: '종로관철동(가나스테이)' });
    expect(one('', '종로관철동(가나스테이)', '부산광역시')).toMatchObject({ sigungu: null });
    expect(one('경상남도 창원시', '경남 창원시(마산합포구)', '경상남도')).toMatchObject({ sigungu: '창원시 마산합포구', complex: null });
    expect(one('충청북도 청주시', '청주시 다자녀 매입임대(상당구)_261029공고', '충청북도')).toMatchObject({ sigungu: '청주시 상당구', complex: null });
    expect(one('제주특별자치도 제주시', '제주 제주시', '제주특별자치도')).toMatchObject({ sigungu: '제주시', complex: null });
  });
  it('상세 주소는 LH 상세 화면만 받는다', () => {
    const u = 'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=20151223&ccrCnntSysDsCd=03&uppAisTpCd=13&aisTpCd=26&mi=1026';
    expect(lhPageParams(u)).toEqual({ panId: '20151223', ccrCnntSysDsCd: '03', uppAisTpCd: '13', aisTpCd: '26', mi: '1026' });
    expect(lhPageParams('https://example.com/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=1')).toBeNull();
    expect(lhPageParams('https://apply.lh.or.kr/lhapply/lhFile.do?fileid=1')).toBeNull();
  });
  it('실행: 시도 기록 → 저장, 화면을 못 받으면 멈춘다', async () => {
    const run = async (html: string | null) => {
      const writes: { ok: boolean; rows?: LhDemandRow[] }[] = [];
      const u = 'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=';
      const stats = await runLhDemand(
        { getText: async () => (html === null ? err({ code: 'timeout', source: 'lh_notice_page', message: '초과' }) : ok(html)) },
        {
          lhDemandCandidates: async () => ok([{ source_notice_id: 'a', detail_url: `${u}1`, sido: null }, { source_notice_id: 'b', detail_url: `${u}2`, sido: null }]),
          setLhDemand: async (w) => {
            writes.push(w);
            return ok('set');
          },
        },
        () => undefined,
      );
      return { stats, writes };
    };
    const good = await run(page);
    expect(good.stats).toMatchObject({ candidates: 2, read: 2, failed: 0 });
    expect(good.writes.map((w) => [w.ok, w.rows?.length])).toEqual([[false, undefined], [true, 2], [false, undefined], [true, 2]]);
    const bad = await run(null);
    expect(bad.stats).toMatchObject({ read: 0, failed: 1 });
    expect(bad.writes).toHaveLength(1);
  });
});

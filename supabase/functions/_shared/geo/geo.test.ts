import { addressTarget, geocodeQuery, withoutRenamedGu } from './address.ts';
import { createJusoGeocoder } from './juso.ts';
import { runGeocode, type GeoPointRow } from './run.ts';
import { inKorea, utmkToWgs84, wgs84ToUtmk } from './utmk.ts';
import { ok, err, type LogEvent } from '../ingest/types.ts';

describe('UTM-K ↔ WGS84', () => {
  it('원점(38°N, 127.5°E)은 (1,000,000, 2,000,000)', () => {
    const p = wgs84ToUtmk({ lat: 38, lng: 127.5 });
    expect(p.x).toBeCloseTo(1_000_000, 3);
    expect(p.y).toBeCloseTo(2_000_000, 3);
    const back = utmkToWgs84(1_000_000, 2_000_000);
    expect(back.lat).toBeCloseTo(38, 9);
    expect(back.lng).toBeCloseTo(127.5, 9);
  });

  it.each([
    [37.5663, 126.9779], // 서울시청 부근
    [35.1796, 129.0756], // 부산
    [33.4996, 126.5312], // 제주
    [37.4563, 130.9057], // 울릉도
  ])('왕복 변환 오차 1mm 미만 (%f, %f)', (lat, lng) => {
    const { x, y } = wgs84ToUtmk({ lat, lng });
    const back = utmkToWgs84(x, y);
    const again = wgs84ToUtmk(back);
    expect(Math.hypot(again.x - x, again.y - y)).toBeLessThan(0.001);
    expect(back.lat).toBeCloseTo(lat, 7);
    expect(back.lng).toBeCloseTo(lng, 7);
  });

  it('서울시청은 원점보다 서쪽·남쪽, 거리는 실제와 맞다', () => {
    const { x, y } = wgs84ToUtmk({ lat: 37.5663, lng: 126.9779 });
    // 127.5°E에서 서쪽으로 약 46km, 38°N에서 남쪽으로 약 48km
    expect(x).toBeGreaterThan(950_000);
    expect(x).toBeLessThan(956_000);
    expect(y).toBeGreaterThan(1_950_000);
    expect(y).toBeLessThan(1_954_000);
  });

  it('한국 범위 밖은 거른다', () => {
    expect(inKorea({ lat: 37.5, lng: 127 })).toBe(true);
    expect(inKorea({ lat: 0, lng: 0 })).toBe(false);
  });
});

describe('geocodeQuery', () => {
  it.each([
    ['서울특별시 광진구 구의동 593-11', '서울특별시 광진구 구의동 593-11'],
    ['서울특별시 용산구 서계동 100-1번지', '서울특별시 용산구 서계동 100-1'],
    ['경기도 고양시 덕양구 호수로16번길 7,대곡역두산위브 202동', '경기도 고양시 덕양구 호수로16번길 7'],
    ['전남광주통합특별시 영암군 삼호읍 삼호중앙로 222(영암용앙2휴먼시아, 201동)', '전남광주통합특별시 영암군 삼호읍 삼호중앙로 222'],
    ['경기도 오산시 가수동 453번지 (오산 세교2지구 M1블록)', '경기도 오산시 가수동 453'],
    ['전북특별자치도 익산시 목천로 30-14(목천동,한스빌아파트) 30-14 (한스빌아파트)', '전북특별자치도 익산시 목천로 30-14'],
    ['경상남도 창원시 성산구 안민동 614-2번지[창원안민 공공지원 민간임대주택 공급촉진지구]', '경상남도 창원시 성산구 안민동 614-2'],
    ['인천광역시 부평구 원적로287번길 25(산곡동)', '인천광역시 부평구 원적로287번길 25'],
    ['경기도 수원시 영통구 원천동 633번지 일원', '경기도 수원시 영통구 원천동 633'],
    ['서울특별시 성동구 마장동 836일원', '서울특별시 성동구 마장동 836'],
    ['서울특별시 은평구 진관동 149-4 일원(은평뉴타운 3-14BL)', '서울특별시 은평구 진관동 149-4'],
    ['서울특별시 성북구 석관동 173-1 외 1필지', '서울특별시 성북구 석관동 173-1'],
    ['서울특별시 중구 광희동1가 166외 7필지', '서울특별시 중구 광희동1가 166'],
    ['서울특별시 중구 인현동 2가 151-1번지 일원', '서울특별시 중구 인현동2가 151-1'],
    ['경기도 수원장안구 천천동81-1번지일원(이목지구D1블록)', '경기도 수원장안구 천천동 81-1'],
    ['경기도 시흥시 장현천로155(시흥장현 공공주택지구 B-10블록)', '경기도 시흥시 장현천로 155'],
    ['서울특별시 강서구 강서로 56길 44', '서울특별시 강서구 강서로56길 44'],
    ['전라남도 여수시 학용동 산 73-3번지 외 4필지', '전라남도 여수시 학용동 산73-3'],
  ])('%s', (input, expected) => {
    expect(geocodeQuery(input)).toBe(expected);
  });

  it.each([
    '경기도 화성시 동탄2택지개발지구 A58BL',
    '충청북도 청주시 흥덕구 오송역세권지구 A블럭 1로트',
    '세종특별자치시 행정중심복합도시 1-1생활권 B10, B11 BL',
    '경기도 고양시 일산동구 장항동 일원 고양장항지구 내 A-2블록',
    '경기도 안산시 단원구 신길동 안산신길2 B-1',
    '서울특별시 강남구',
    '',
    null,
  ])('건물을 특정할 수 없으면 null: %s', (input) => {
    expect(geocodeQuery(input)).toBeNull();
  });

  it('검색 API가 막는 문자는 뺀다', () => {
    expect(geocodeQuery('서울특별시 중랑구 망우로 <266>')).toBe('서울특별시 중랑구 망우로 266');
  });
});

describe('addressTarget', () => {
  it('도로명과 지번을 가른다', () => {
    expect(addressTarget('서울특별시 중구 세종대로 110')).toEqual({ name: '세종대로', isRoad: true, mountain: false, main: 110, sub: 0 });
    expect(addressTarget('전라남도 여수시 학용동 산73-3')).toEqual({ name: '학용동', isRoad: false, mountain: true, main: 73, sub: 3 });
  });
  it('인천 개편 전 구 이름만 뺀다', () => {
    expect(withoutRenamedGu('인천광역시 서구 매밭로 130')).toBe('인천광역시 매밭로 130');
    expect(withoutRenamedGu('인천광역시 부평구 산곡동 52-11')).toBeNull();
    expect(withoutRenamedGu('서울특별시 중구 세종대로 110')).toBeNull();
  });
});

function jsonFetch(responses: unknown[]) {
  const calls: { url: string; body: string }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: String(init?.body ?? '') });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next), { status: 200 });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const common = (code = '0') => ({ errorCode: code, errorMessage: code === '0' ? '정상' : '오류', totalCount: '1' });

describe('createJusoGeocoder', () => {
  const seoul = wgs84ToUtmk({ lat: 37.5663, lng: 126.9779 });

  it('검색 → 좌표 두 번 불러 위경도를 돌려준다', async () => {
    const { fn, calls } = jsonFetch([
      { results: { common: common(), juso: [{ admCd: '1114010300', rnMgtSn: '111402005001', udrtYn: '0', rn: '세종대로', buldMnnm: 110, buldSlno: 0 }] } },
      { results: { common: common(), juso: [{ entX: String(seoul.x), entY: String(seoul.y) }] } },
    ]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    const r = await g.geocode('서울특별시 중구 세종대로 110');
    expect(r).toEqual({ ok: true, value: { kind: 'ok', lat: 37.5663, lng: 126.9779 } });
    expect(calls[0]!.url).toContain('addrLinkApi.do');
    expect(calls[0]!.body).toContain('confmKey=S');
    expect(calls[1]!.url).toContain('addrCoordApi.do');
    expect(calls[1]!.body).toContain('confmKey=C');
    expect(calls[1]!.body).toContain('buldSlno=0');
  });

  it('검색 결과가 없으면 not_found, 좌표 API는 부르지 않는다', async () => {
    const { fn, calls } = jsonFetch([{ results: { common: { ...common(), totalCount: '0' }, juso: [] } }]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    expect(await g.geocode('서울특별시 중구 없는로 1')).toEqual(ok({ kind: 'not_found' }));
    expect(calls).toHaveLength(1);
  });

  it('번호가 다른 결과는 쓰지 않는다 (신림동 1644 → 1644-4)', async () => {
    const hit = { admCd: '1', rnMgtSn: '2', udrtYn: '0', rn: '조원로', buldMnnm: '5', buldSlno: '6', emdNm: '신림동', lnbrMnnm: '1644', lnbrSlno: '4', mtYn: '0' };
    const { fn, calls } = jsonFetch([{ results: { common: common(), juso: [hit] } }]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    expect(await g.geocode('서울특별시 관악구 신림동 1644')).toEqual(ok({ kind: 'not_found' }));
    expect(calls).toHaveLength(1);
  });

  it('첫 건물에 좌표가 없으면 같은 주소의 다음 건물로, 인천 옛 구 이름은 빼고 다시 묻는다', async () => {
    const hit = { admCd: '1', rnMgtSn: '2', udrtYn: '0', sggNm: '검단구', rn: '매밭로', buldMnnm: '130', buldSlno: '0' };
    const { fn, calls } = jsonFetch([
      { results: { common: common(), juso: [] } },
      { results: { common: common(), juso: [hit, hit] } },
      { results: { common: common(), juso: [] } },
      { results: { common: common(), juso: [{ entX: String(seoul.x), entY: String(seoul.y) }] } },
    ]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    expect(await g.geocode('인천광역시 서구 매밭로 130')).toMatchObject({ ok: true, value: { kind: 'ok' } });
    expect(calls).toHaveLength(4);
  });

  it('API 오류 코드는 err, 로그에 키를 남기지 않는다', async () => {
    const events: LogEvent[] = [];
    const { fn } = jsonFetch([{ results: { common: common('E0001'), juso: null } }]);
    const g = createJusoGeocoder({ searchKey: 'SECRET', coordKey: 'C', fetch: fn, minIntervalMs: 0, log: (e) => events.push(e) });
    const r = await g.geocode('서울특별시 중구 세종대로 110');
    expect(r.ok).toBe(false);
    expect(JSON.stringify(events)).not.toContain('SECRET');
  });

  it('범위 밖 좌표는 not_found', async () => {
    const { fn } = jsonFetch([
      { results: { common: common(), juso: [{ admCd: '1', rnMgtSn: '2', udrtYn: '0', rn: '세종대로', buldMnnm: '110' }] } },
      { results: { common: common(), juso: [{ entX: '1', entY: '1' }] } },
    ]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    expect(await g.geocode('서울특별시 중구 세종대로 110')).toEqual(ok({ kind: 'not_found' }));
  });

  it('네트워크 오류는 err', async () => {
    const { fn } = jsonFetch([new Error('boom')]);
    const g = createJusoGeocoder({ searchKey: 'S', coordKey: 'C', fetch: fn, minIntervalMs: 0 });
    const r = await g.geocode('서울특별시 중구 세종대로 110');
    expect(r.ok).toBe(false);
  });
});

describe('runGeocode', () => {
  const log = () => {};

  it('건물번호 없는 주소는 skipped, 같은 검색어는 한 번만 묻는다', async () => {
    const saved: GeoPointRow[] = [];
    const asked: string[] = [];
    const stats = await runGeocode(
      {
        pending: async () => ok(['서울특별시 중랑구 망우로 266', '서울특별시 중랑구 망우로 266 (상봉동)', '경기도 화성시 동탄2택지개발지구 A58BL', '부산광역시 부산진구 부전동 390-1']),
        save: async (rows) => {
          saved.push(...rows);
          return ok(rows.length);
        },
      },
      {
        geocode: async (q) => {
          asked.push(q);
          return ok(q.includes('부전동') ? { kind: 'not_found' as const } : { kind: 'ok' as const, lat: 37.6, lng: 127.09 });
        },
      },
      log,
      { limit: 50, deadline: Number.MAX_SAFE_INTEGER },
    );
    expect(asked).toEqual(['서울특별시 중랑구 망우로 266', '부산광역시 부산진구 부전동 390-1']);
    expect(stats).toMatchObject({ pending: 4, ok: 2, not_found: 1, skipped: 1, failed: 0, saved: 4 });
    expect(saved.find((r) => r.status === 'skipped')?.query).toBeNull();
  });

  it('연속 3번 실패하면 멈추고, 실패한 주소는 저장하지 않는다', async () => {
    let calls = 0;
    const saved: GeoPointRow[] = [];
    const stats = await runGeocode(
      {
        pending: async () => ok(['서울특별시 중구 세종대로 1', '서울특별시 중구 세종대로 2', '서울특별시 중구 세종대로 3', '서울특별시 중구 세종대로 4']),
        save: async (rows) => {
          saved.push(...rows);
          return ok(rows.length);
        },
      },
      {
        geocode: async () => {
          calls++;
          return err({ code: 'api', source: 'juso_search', message: 'E0001' });
        },
      },
      log,
      { limit: 50, deadline: Number.MAX_SAFE_INTEGER },
    );
    expect(calls).toBe(3);
    expect(stats.failed).toBe(3);
    expect(saved).toHaveLength(0);
  });

  it('마감 시각이 지나면 남은 주소는 다음 회차로 넘긴다', async () => {
    let t = 0;
    const stats = await runGeocode(
      { pending: async () => ok(['서울특별시 중구 세종대로 1', '서울특별시 중구 세종대로 2']), save: async (rows) => ok(rows.length) },
      { geocode: async () => ok({ kind: 'not_found' as const }) },
      log,
      { limit: 50, deadline: 0, now: () => t++ },
    );
    expect(stats.not_found).toBe(1);
  });
});

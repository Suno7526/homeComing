import { deflateRawSync } from 'node:zlib';
import { areasFromListCells, areasFromNoticeText, xlsxCells } from './pdf-areas.ts';

describe('공고문 글자 → 단지 시군구', () => {
  // 울산도시공사 2026 하반기 율동위드유 공고문 실측 줄 (숫자·주소만)
  const ulsan = [
    '1. 단지개요 : 울산광역시 북구 율동로 68',
    '단지명 소재지 동수 세대수 입주일',
    '율동위드유 아파트 울산광역시 북구 율동로68 4개동, 437세대 `22. 10.',
    '(울산광역시 남구 두왕로 318)',
    '주 소 울산광역시 남구 두왕로 318, 울산도시공사 2층 주택사업팀',
  ].join('\n');

  it('단지 줄의 주소만 읽고 공사 사무실 주소는 뺀다', () => {
    expect(areasFromNoticeText(ulsan, '울산광역시')).toEqual(['북구']);
  });

  it('단지 위치 표의 줄을 읽는다 (대구도시개발공사 실측)', () => {
    const daegu = [
      '단지명 단지 위치 건설호수 주차대수 구조 및 난방 최초입주',
      '인동촌 청아람',
      '더 영 대구광역시 서구 비산동 68-21번지 1개동 12호 지상 12대 벽식구조 ·',
      '상인3동 청아람',
      '더 영 대구광역시 달서구 상인동 1197-2번지 1개동 8호 지상 8대 벽식구조 ·',
      '- 장소 : 대구도시개발공사 1층 주거복지처 (주소 : 대구광역시 북구 침산로 73 (고성동3가 1-1))',
    ].join('\n');
    expect(areasFromNoticeText(daegu, '대구광역시')).toEqual(['서구', '달서구']);
    const four = [
      '1. 건설위치',
      '단지명 위치 공급호수 입주',
      '수성알파시티 청아람 대구광역시 수성구 알파시티2로 96 156호 \'21.07.',
      '원대 청아람 더 영 대구광역시 서구 달서천로76길 10 12호 \'23.05.',
      '송현 청아람 더 영 대구광역시 달서구 앞산순환로63길 51 9호 \'23.05.',
      '안심 청아람 더 영 대구광역시 동구 안심뉴타운5로 30 366호 \'24.08.',
    ].join('\n');
    expect(areasFromNoticeText(four, '대구광역시')).toEqual(['수성구', '서구', '달서구', '동구']);
  });

  it('접수처 주소만 있으면 빈 배열', () => {
    const daejeon = ['• 주택별 소재지, 임대조건 등 세부내역은 첨부 “주택목록”', '• 우편접수: 대전광역시 중구 중앙로 118(대흥동) 대전도시공사 주거복지1팀'].join('\n');
    expect(areasFromNoticeText(daejeon, '대전광역시')).toEqual([]);
  });

  it('다른 시도 주소는 빼고, 여러 단지면 많이 나온 순', () => {
    const t = ['공급위치: 경기도 화성시 동탄대로 1 (A단지)', '공급위치: 경기도 수원시 권선구 세권로 2 (B단지)', '단지 위치 경기도 수원시 권선구 세권로 2', '주택 소재지 서울특별시 강남구 테헤란로 1'].join('\n');
    expect(areasFromNoticeText(t, '경기도')).toEqual(['수원시 권선구', '화성시']);
  });
});

describe('주택목록 칸 → 시군구', () => {
  it('시도 없이 구로 시작하는 주소 칸을 센다', () => {
    const cells = ['연번', '서구 유등로465번길 61(OO빌, 가장동, 청년임대)', '유성구 궁동로 71(OO팰리스, 궁동, 청년임대)', '유성구 대학로 39-14 (OO팰리스2차, 봉명동, 청년임대)', '청년임대', '대덕구 한남로102번길 20(OO빌, 오정동, 청년임대)'];
    expect(areasFromListCells(cells, '대전광역시')).toEqual(['유성구', '서구', '대덕구']);
  });
  it('다른 시도 전체 주소는 뺀다', () => {
    expect(areasFromListCells(['충청남도 천안시 서북구 불당로 1', '대전광역시 서구 둔산로 1'], '대전광역시')).toEqual(['서구']);
  });
});

/** 최소 zip (deflate) — 중앙 디렉터리까지 */
function zip(files: Record<string, string>): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

describe('xlsxCells', () => {
  it('공유 문자열과 inline 문자열을 읽는다', async () => {
    const bytes = zip({
      'xl/sharedStrings.xml': '<sst><si><t>주소</t></si><si><r><t>서구 유등로 1</t></r><r><t>(A&amp;B빌)</t></r></si></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet><c t="inlineStr"><is><t>유성구 궁동로 71</t></is></c><c><v>3</v></c></worksheet>',
      'xl/styles.xml': '<x/>',
    });
    expect((await xlsxCells(bytes)).sort()).toEqual(['서구 유등로 1(A&B빌)', '유성구 궁동로 71', '주소'].sort());
  });
  it('zip이 아니면 빈 배열', async () => expect(await xlsxCells(new Uint8Array([1, 2, 3]))).toEqual([]));
});

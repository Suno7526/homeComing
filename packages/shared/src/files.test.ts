import { fileGroup, fileLabel, splitFiles } from './files';

const f = (name: string, kind = 'pdf') => ({ kind, name });

describe('fileGroup', () => {
  it.each([
    ['과천주암_C2블록_신혼희망타운_행복주택_입주자모집공고문.pdf', 'notice'],
    ['261216김천삼락행복주택입주자격완화예비입주자모집.pdf', 'notice'],
    ['(261211)_힐스테이트_구리역_장기전세주택_입주자_및_예비입주자_모집공고(주택번호부여)_확인.pdf', 'notice'],
    ['붙임. 경기도형 청년창업특화주택 입주자 추가 모집 공고문(2026.11.12. 공고).pdf', 'notice'],
    ['중동경남아너스빌일반매각공고(선착순_261106).pdf', 'notice'],
    ['과천주암_C2블록_신혼희망타운_행복주택_팸플릿.pdf', 'guide'],
    ['여기가_입주자모집공고문_QA_프리웰.pdf', 'guide'],
    ['(요약)261215광주첨단H-1BL행복주택예비입주자모집공고.pdf', 'guide'],
    ['제52차 장기전세주택 신규 공급주택 입주자 유의사항(개별)(최종).pdf', 'guide'],
    ['김천삼락행복주택.pdf', 'guide'],
    ['별첨1.공통제출서류(개인정보,자산,금융정보,예비자)_전원필수제출.hwpx', 'form'],
    ['별첨4.본인행정정보제공요구서.hwpx', 'form'],
    ['양식_2026년 하반기 청년매입임대주택 입주대기자 모집공고_20261217.hwp', 'form'],
    ['2026년 하반기 율동위드유아파트 주거약자 예비입주자 모집공고 붙임서류_최종.pdf', 'form'],
    ['3.주택취득자금조달및입주계획서.hwpx', 'form'],
    ['261215공고_청년매입임대주택공급대상주택목록(충북).xlsx', 'homes'],
    ['261215잔여세대동호표(대전대동21블록).pdf', 'homes'],
    ['3_ 평면도.pdf', 'image'],
    ['광주첨단H-1위치도.bmp', 'image'],
  ])('%s → %s', (name, group) => {
    expect(fileGroup(f(name))).toBe(group);
  });

  it('그림 첨부는 이름과 상관없이 사진·도면', () => {
    expect(fileGroup(f('모집공고.jpg', 'image'))).toBe('image');
  });
});

it('fileLabel: 확장자를 떼고 형식을 읽기 쉽게', () => {
  expect(fileLabel(f('과천주암_C2블록_공고문.hwpx', 'hwp'))).toEqual({ title: '과천주암 C2블록 공고문', type: '한글' });
  expect(fileLabel({ kind: 'pdf', name: null })).toEqual({ title: '첨부 파일', type: 'PDF' });
  expect(fileLabel(f('공고(2026.12.15)', 'pdf'))).toEqual({ title: '공고(2026.12.15)', type: 'PDF' });
});

it('splitFiles: 모집공고문은 PDF가 먼저', () => {
  const s = splitFiles([f('공고문.hwpx', 'hwp'), f('공고문.pdf'), f('위임장.hwpx', 'hwp')]);
  expect(s.notice.map((x) => x.name)).toEqual(['공고문.pdf', '공고문.hwpx']);
  expect(s.form).toHaveLength(1);
});

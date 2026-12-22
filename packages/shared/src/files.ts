// 공고 첨부를 모집공고문과 나머지로 나눈다. 기관마다 분류 값이 없거나 달라서 파일 이름으로 가린다.

export type FileGroup = 'notice' | 'homes' | 'guide' | 'form' | 'image';

export const FILE_GROUP_LABEL: Record<FileGroup, string> = {
  notice: '모집공고문',
  homes: '주택 목록',
  guide: '안내 자료',
  form: '제출 서류 양식',
  image: '사진·도면',
};

/** 모집공고문 다음에 보여 주는 순서 */
export const EXTRA_FILE_GROUPS: readonly FileGroup[] = ['homes', 'guide', 'form', 'image'];

interface FileLike {
  kind: string;
  name: string | null;
}

const EXT = /\.([a-z0-9]{2,5})$/i;
const IMAGE = /\.(bmp|jpe?g|png|gif)$/i;
const DRAWING = /(위치도|배치도|조감도|평면도|교통망도|이용계획도|투시도)/;
// "(주택번호부여)_확인.pdf" 같은 공고문이 있어 "확인"만으로는 양식으로 보지 않는다
const FORM = /(양식|서식|신청서|제출\s*서류|붙임\s*서류|위임장|동의서|서약서|각서|확인서|요구서|계획서|별첨|별지)/;
const HOMES = /(주택\s*목록|동호표)/;
const GUIDE = /(Q\s*&?\s*A|팸플릿|팜플[렛릿]|팜플렛|카탈로그|유의\s*사항|매뉴얼|요약)/i;
const NOTICE = /(공고|입주자\s*모집)/;

export function fileGroup(f: FileLike): FileGroup {
  const name = (f.name ?? '').normalize('NFC');
  if (f.kind === 'image' || IMAGE.test(name)) return 'image';
  if (HOMES.test(name)) return 'homes';
  if (FORM.test(name)) return 'form';
  if (GUIDE.test(name)) return 'guide';
  if (NOTICE.test(name)) return 'notice';
  if (DRAWING.test(name)) return 'image';
  // LH 예비입주자 공고: "261216김천삼락행복주택입주자격완화예비입주자모집.pdf"는 위에서 걸린다. 이름을 모르는 문서는 안내 자료
  return 'guide';
}

const TYPE_NAME: Record<string, string> = {
  pdf: 'PDF', hwp: '한글', hwpx: '한글', hwtx: '한글', xls: '엑셀', xlsx: '엑셀', zip: '압축',
  bmp: '사진', jpg: '사진', jpeg: '사진', png: '사진', gif: '사진', doc: '워드', docx: '워드',
};

/** 파일 이름에서 확장자를 떼고 형식 이름을 돌려준다 ("공고문.hwpx" → 공고문 · 한글) */
export function fileLabel(f: FileLike): { title: string; type: string | null } {
  const name = (f.name ?? '').normalize('NFC').trim();
  const ext = EXT.exec(name)?.[1]?.toLowerCase();
  const known = ext && TYPE_NAME[ext] ? ext : null;
  const kind = { pdf: 'PDF', hwp: '한글', image: '사진' }[f.kind] ?? null;
  const title = (known ? name.slice(0, -known.length - 1) : name).replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return { title: title || '첨부 파일', type: known ? (TYPE_NAME[known] ?? null) : kind };
}

/** 모집공고문은 휴대폰에서 바로 열리는 PDF를 앞에 둔다. 나머지는 받은 순서 그대로 */
export function splitFiles<F extends FileLike>(files: readonly F[]): Record<FileGroup, F[]> {
  const out: Record<FileGroup, F[]> = { notice: [], homes: [], guide: [], form: [], image: [] };
  for (const f of files) out[fileGroup(f)].push(f);
  const pdf = (f: F) => (fileLabel(f).type === 'PDF' ? 0 : 1);
  out.notice.sort((a, b) => pdf(a) - pdf(b));
  return out;
}

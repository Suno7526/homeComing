// 공고 이미지 → OCR용 흑백 PNG. 3배 키우고, 표 테두리(길게 이어진 가로·세로 선)를 지운다.
// 표 칸 숫자가 테두리와 붙어 "36,500,000"을 "38,500,000"처럼 잘못 읽는 것을 막는다.
import sharp from 'sharp';

/** 원본 기준 이 길이(px)보다 길게 이어진 선은 글자가 아니라 표 테두리로 본다 */
const LINE_H = 40;
const LINE_V = 22;

export async function prepareForOcr(bytes, { scale = 3, darkBelow = 170 } = {}) {
  const meta = await sharp(bytes).metadata();
  if (!meta.width || !meta.height) throw new Error('이미지 크기를 모른다');
  const { data, info } = await sharp(bytes).resize({ width: meta.width * scale }).grayscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const dark = new Uint8Array(w * h);
  const out = Buffer.alloc(w * h, 255);
  for (let i = 0; i < w * h; i++) {
    if (data[i] < darkBelow) {
      dark[i] = 1;
      out[i] = 0;
    }
  }
  const H = LINE_H * scale;
  const V = LINE_V * scale;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      if (!dark[y * w + x]) { x++; continue; }
      let e = x;
      while (e < w && dark[y * w + e]) e++;
      if (e - x >= H) out.fill(255, y * w + x, y * w + e);
      x = e;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; ) {
      if (!dark[y * w + x]) { y++; continue; }
      let e = y;
      while (e < h && dark[e * w + x]) e++;
      if (e - y >= V) for (let k = y; k < e; k++) out[k * w + x] = 255;
      y = e;
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
}

// 표 그림을 선으로 나눠 칸 하나하나의 위치를 찾는다 (합쳐진 칸은 합쳐진 대로 한 칸이다)
import sharp from 'sharp';

const LINE_DARK = 205;
const TEXT_DARK = 170;
/** 원본 기준(px). 글자 획보다 길어야 선으로 본다 */
const MIN_H = 30;
const MIN_V = 17;

/** 회색 그림 → { cells: [{l,t,r,b}], w, h, data }. 표가 없으면 cells가 빈 배열 */
export async function tableCells(bytes) {
  const { data, info } = await sharp(bytes).flatten({ background: '#fff' }).grayscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const line = new Uint8Array(w * h);
  const runs = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      if (data[y * w + x] >= LINE_DARK) { x++; continue; }
      let e = x;
      while (e < w && data[y * w + e] < LINE_DARK) e++;
      if (e - x >= MIN_H) { runs.push({ y, l: x, r: e }); line.fill(1, y * w + x, y * w + e); }
      x = e;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; ) {
      if (data[y * w + x] >= LINE_DARK) { y++; continue; }
      let e = y;
      while (e < h && data[e * w + x] < LINE_DARK) e++;
      if (e - y >= MIN_V) for (let k = y; k < e; k++) line[k * w + x] = 1;
      y = e;
    }
  }
  // 바깥 세로선이 없는 표(미리내집)는 가로선 양 끝을 막는다
  const wide = runs.filter((r) => r.r - r.l > w * 0.6);
  if (wide.length > 1) {
    const [l, r, t, b] = [Math.min(...wide.map((x) => x.l)), Math.max(...wide.map((x) => x.r)) - 1, wide[0].y, wide.at(-1).y];
    for (let y = t; y <= b; y++) line[y * w + l] = line[y * w + r] = 1;
  }
  const seen = new Uint8Array(w * h);
  const cells = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (line[s] || seen[s]) continue;
    let [l, r, t, b, n] = [w, 0, h, 0, 0];
    seen[s] = 1;
    stack.push(s);
    while (stack.length > 0) {
      const p = stack.pop();
      const x = p % w;
      const y = (p - x) / w;
      n++;
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
      for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) {
        if (q !== false && !line[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    // 네모를 거의 채우는 것만 칸이다
    if (r - l >= 12 && b - t >= 12 && b - t < h * 0.6 && r - l < w * 0.6 && n > (r - l + 1) * (b - t + 1) * 0.85) cells.push({ l, t, r: r + 1, b: b + 1 });
  }
  return { cells, w, h, data };
}

/** 칸 안의 글자만 남기고 키운 그림. 빈 칸이면 null */
export async function cellImage({ data, w, h }, c, scale) {
  let [l, r, t, b] = [c.r, c.l, c.b, c.t];
  for (let y = c.t + 1; y < c.b - 1; y++) for (let x = c.l + 1; x < c.r - 1; x++) if (data[y * w + x] < TEXT_DARK) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  if (r <= l || b <= t) return null;
  const box = { left: Math.max(c.l, l - 1), top: Math.max(c.t, t - 1) };
  const pad = 8;
  const cut = await sharp(data, { raw: { width: w, height: h, channels: 1 } }).extract({ ...box, width: Math.min(c.r, r + 1) - box.left, height: Math.min(c.b, b + 1) - box.top }).toColourspace('b-w').extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#fff' }).png().toBuffer();
  const { width } = await sharp(cut).metadata();
  return sharp(cut).resize({ width: Math.round(width * scale), kernel: 'cubic' }).grayscale().png().toBuffer();
}

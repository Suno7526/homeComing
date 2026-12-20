// 앱 아이콘·스플래시·파비콘을 코드로 그린다 (집 + 알림 점). 색은 packages/shared/src/theme.ts의 토큰에서 읽는다.
// 실행: node apps/mobile/scripts/make-icons.mjs  → apps/mobile/assets/images/*.png 를 덮어쓴다.
// 거리장(SDF)으로 그려 모서리가 둥글고 가장자리가 부드럽다. 외부 의존성은 pngjs뿐.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'assets', 'images');
const themeSrc = readFileSync(join(here, '..', '..', '..', 'packages', 'shared', 'src', 'theme.ts'), 'utf8');
const lightBlock = themeSrc.slice(themeSrc.indexOf('const light'), themeSrc.indexOf('const dark'));
const token = (name) => {
  const m = lightBlock.match(new RegExp(`\\b${name}: '#([0-9A-Fa-f]{6})'`));
  if (!m) throw new Error(`토큰 ${name}을 theme.ts에서 찾지 못했어요`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
};
const ACCENT = token('accent');
const URGENT = token('urgent');
const WHITE = [255, 255, 255];

// ───────── 거리 함수 (1024 단위 좌표) ─────────
const len = (x, y) => Math.hypot(x, y);
function sdPolygon(px, py, pts) {
  let d = Infinity;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j];
    const [bx, by] = pts[i];
    const ex = bx - ax, ey = by - ay;
    const wx = px - ax, wy = py - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, len(wx - ex * t, wy - ey * t));
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
function sdRoundBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  return len(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const sdCircle = (px, py, cx, cy, r) => len(px - cx, py - cy) - r;

// 집: 오각형을 R만큼 부풀려 둥근 모서리. 문은 아래로 뚫린 홈. 오른쪽 위에 알림 점(주변은 띄움)
const HOUSE = [[512, 318], [712, 478], [712, 724], [312, 724], [312, 478]];
const R = 44;
const DOT = { x: 726, y: 330, r: 70, gap: 30 };
// 점까지 포함한 덩어리가 가운데 오게
const SHIFT_X = -20, SHIFT_Y = 14;

function glyph(u, v) {
  const x = u - SHIFT_X, y = v - SHIFT_Y;
  const house = sdPolygon(x, y, HOUSE) - R;
  const door = sdRoundBox(x, y, 512, 700, 56, 90, 26);
  const ring = sdCircle(x, y, DOT.x, DOT.y, DOT.r + DOT.gap);
  return { house: Math.max(house, -door, -ring), dot: sdCircle(x, y, DOT.x, DOT.y, DOT.r) };
}

// ───────── 그리기 ─────────
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const cover = (sdPx) => Math.max(0, Math.min(1, 0.5 - sdPx));

/**
 * size: 픽셀, scale: 글리프 크기(1 = 아이콘 기준), bg: 'full' | 'tile' | null,
 * glyphColor, dotColor (null이면 글리프 색)
 */
function render(file, { size, scale = 1, bg = 'full', glyphColor = WHITE, dotColor = URGENT }) {
  const png = new PNG({ width: size, height: size });
  const unit = size / 1024; // 1024 단위 → 픽셀
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u0 = ((px + 0.5) / size) * 1024;
      const v0 = ((py + 0.5) / size) * 1024;
      // 배경: 위쪽이 조금 밝은 세로 그라데이션
      let rgb = mix(mix(ACCENT, WHITE, 0.14), ACCENT, v0 / 1024);
      let a = 0;
      if (bg === 'full') a = 1;
      else if (bg === 'tile') a = cover(sdRoundBox(u0, v0, 512, 512, 512, 512, 230) * unit);
      // 글리프 (scale로 가운데 기준 확대·축소)
      const u = 512 + (u0 - 512) / scale;
      const v = 512 + (v0 - 512) / scale;
      const g = glyph(u, v);
      const k = unit * scale;
      const cHouse = cover(g.house * k);
      const cDot = cover(g.dot * k);
      for (const [c, col] of [[cHouse, glyphColor], [cDot, dotColor ?? glyphColor]]) {
        if (c <= 0) continue;
        const na = c + a * (1 - c);
        rgb = na > 0 ? rgb.map((v2, i) => (col[i] * c + v2 * a * (1 - c)) / na) : rgb;
        a = na;
      }
      const o = (py * size + px) * 4;
      png.data[o] = Math.round(rgb[0]);
      png.data[o + 1] = Math.round(rgb[1]);
      png.data[o + 2] = Math.round(rgb[2]);
      png.data[o + 3] = Math.round(a * 255);
    }
  }
  writeFileSync(join(out, file), PNG.sync.write(png));
  console.log(`${file} ${size}×${size}`);
}

// iOS·기본 아이콘: 꽉 찬 배경 (iOS가 모서리를 깎는다)
render('icon.png', { size: 1024 });
// Android 적응형: 전경은 안전 영역(가운데 66%) 안에 들어가게 줄이고, 배경은 단색
render('android-icon-foreground.png', { size: 512, scale: 0.62, bg: null });
render('android-icon-background.png', { size: 512, scale: 0.001, bg: 'full', glyphColor: ACCENT, dotColor: ACCENT });
render('android-icon-monochrome.png', { size: 432, scale: 0.62, bg: null, dotColor: null });
// 스플래시·파비콘: 둥근 타일
render('splash-icon.png', { size: 512, bg: 'tile' });
render('favicon.png', { size: 48, bg: 'tile' });

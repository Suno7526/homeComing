// 월세표 쪽을 여섯 번 다르게 읽는다 (sh-ocr.ts agreedRentRows가 둘 이상 같은 값만 고른다)
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { agreedRentRows, hasRentTable } from '../../supabase/functions/_shared/ingest/sh-ocr.ts';
import { tesseract } from './common.mjs';
import { prepareForOcr } from './image.mjs';

/** text: 표 선을 지우고 읽은 첫 글자. 월세표가 없으면 빈 배열 */
export async function readRents(bytes, text, png, scales = [2, 3]) {
  if (!hasRentTable(text)) return [];
  const { width } = await sharp(bytes).metadata();
  const reads = [text];
  for (const scale of scales) {
    // 선을 지우지 않은 회색 그림이라 앞 방식과 다른 곳에서 틀린다
    await writeFile(png, await sharp(bytes).resize({ width: Math.round(width * scale), kernel: 'cubic' }).grayscale().png().toBuffer());
    reads.push(await tesseract(png));
    if (scale === scales.at(-1)) reads.push(await tesseract(png, { psm: '11' }));
  }
  // 작은 글자가 빽빽한 표(행복주택 별표)는 선을 지우고 더 크게 볼 때 잘 읽힌다
  for (const scale of [5, 6]) {
    await writeFile(png, await prepareForOcr(bytes, { scale }));
    reads.push(await tesseract(png));
  }
  return agreedRentRows(reads);
}

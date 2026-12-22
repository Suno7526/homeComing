// PDF 쪽 → PNG. 표가 그림이거나 글자 정보가 없는 공고문을 OCR하려고 쓴다.
import { definePDFJSModule, getDocumentProxy, renderPageAsImage } from 'unpdf';

let ready = null;

/** 쪽을 차례로 그림으로 준다. 배율 2면 A4 한 쪽이 약 1190×1680 */
export async function openPdf(bytes) {
  ready ??= definePDFJSModule(() => import('pdfjs-dist/legacy/build/pdf.mjs'));
  await ready;
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  return {
    count: doc.numPages,
    text: async (n) => (await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str ?? '').join(' '),
    png: async (n, scale = 2) => Buffer.from(await renderPageAsImage(doc, n, { scale, canvasImport: () => import('@napi-rs/canvas') })),
  };
}

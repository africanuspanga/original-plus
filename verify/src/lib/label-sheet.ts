import { drawLabel, HAIR, INK, LABEL_H, LABEL_W, mm, openKit, SOFT, type Label } from "./label-art";

export const PER_PAGE = 24;
/** Labels in one PDF. Twenty pages is easy to send, open and reprint. */
export const PER_FILE = 480;

const COLS = 4;
const ROWS = 6;
const LEFT = 9;
const TOP = 17;
const GAP_X = 4;
const GAP_Y = 5;

/** A4 sheets for the printer, 24 labels each, with cut marks in the gaps. */
export async function labelSheet(labels: Label[], info: { batch: string; product: string; first: number; total: number }) {
  const kit = await openKit();
  kit.doc.setTitle(`${info.batch} labels ${info.first} to ${info.first + labels.length - 1}`);
  kit.doc.setAuthor("Original Plus");
  kit.doc.setCreator("Original Plus");
  kit.doc.setProducer("Original Plus");
  const pages = Math.ceil(labels.length / PER_PAGE);

  for (let p = 0; p < pages; p++) {
    const page = kit.doc.addPage([mm(210), mm(297)]);
    const from = info.first + p * PER_PAGE;
    const slice = labels.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
    const top = (v: number) => mm(297 - v);

    page.drawText(`${info.batch}  ${info.product}`, { x: mm(LEFT), y: top(9.5), size: 8, font: kit.medium, color: INK });
    const range = `Labels ${from} to ${from + slice.length - 1} of ${info.total}`;
    page.drawText(range, { x: mm(210 - LEFT) - kit.regular.widthOfTextAtSize(range, 8), y: top(9.5), size: 8, font: kit.regular, color: SOFT });

    slice.forEach((label, i) => {
      const x = LEFT + (i % COLS) * (LABEL_W + GAP_X);
      const y = 297 - TOP - LABEL_H - Math.floor(i / COLS) * (LABEL_H + GAP_Y);
      drawLabel(kit, page, label, mm(x), mm(y));
      for (const [cx, sx] of [[x, -1], [x + LABEL_W, 1]] as const) {
        for (const [cy, sy] of [[y, -1], [y + LABEL_H, 1]] as const) {
          const tick = (x1: number, y1: number, x2: number, y2: number) =>
            page.drawLine({ start: { x: mm(x1), y: mm(y1) }, end: { x: mm(x2), y: mm(y2) }, thickness: 0.3, color: HAIR });
          tick(cx + sx * 0.4, cy, cx + sx * 1.7, cy);
          tick(cx, cy + sy * 0.4, cx, cy + sy * 1.7);
        }
      }
    });
    page.drawText("Print at 100%. Each label is 45 x 40 mm. Scratch coating covers the grey strip only.",
      { x: mm(LEFT), y: mm(4.5), size: 6.5, font: kit.regular, color: SOFT });
  }
  return { bytes: await kit.doc.save(), pages, rows: ROWS };
}

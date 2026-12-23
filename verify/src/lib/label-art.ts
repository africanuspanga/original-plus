import fs from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { SUPPORT_PHONE, VERIFY_HOST, VERIFY_URL } from "./brand";
import { groupDigits } from "./format";

/** Millimetres to PDF points. */
export const mm = (v: number) => (v * 72) / 25.4;

export const INK = rgb(0.09, 0.09, 0.09);
export const SOFT = rgb(0.36, 0.36, 0.36);
export const HAIR = rgb(0.82, 0.82, 0.81);
export const GOLD = rgb(0.949, 0.769, 0);
const SILVER = rgb(0.87, 0.875, 0.875);
const SILVER_LINE = rgb(0.945, 0.948, 0.948);

export interface Label { serial: string; token: string; code: string; product: string; size: string | null }
export interface Kit { doc: PDFDocument; regular: PDFFont; medium: PDFFont; bold: PDFFont; logo: PDFImage }

export async function openKit(root = process.cwd()): Promise<Kit> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = async (w: number) =>
    doc.embedFont(await fs.readFile(path.join(root, "src/fonts", `Inter-${w}.ttf`)), { subset: true });
  const [regular, medium, bold, logoFile] = await Promise.all([
    font(400), font(500), font(700), fs.readFile(path.join(root, "public/logo-mark.png")),
  ]);
  return { doc, regular, medium, bold, logo: await doc.embedPng(logoFile) };
}

export const labelUrl = (token: string) => `${VERIFY_URL}/${token}`;

/**
 * The QR as one vector shape in pure black. Black prints from a single plate,
 * so it cannot blur through misaligned colours the way a mixed dark would.
 * Squares are joined along each row, which leaves no hairline gaps on screen.
 */
export function drawQr(page: PDFPage, text: string, x: number, y: number, side: number) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const unit = side / n;
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!modules.get(r, c)) continue;
      let end = c;
      while (end + 1 < n && modules.get(r, end + 1)) end++;
      d += `M${c * unit} ${r * unit}H${(end + 1) * unit}V${(r + 1) * unit}H${c * unit}Z`;
      c = end;
    }
  }
  page.drawSvgPath(d, { x, y: y + side, color: rgb(0, 0, 0) });
  return n;
}

export function fitText(text: string, font: PDFFont, size: number, width: number, min: number): { text: string; size: number } {
  let s = size;
  while (s > min && font.widthOfTextAtSize(text, s) > width) s -= 0.1;
  let t = text;
  while (t.length > 4 && font.widthOfTextAtSize(t, s) > width) t = t.slice(0, -1).trimEnd();
  return { text: t, size: s };
}

/** Breaks a name over two lines at a space, as evenly as the words allow. */
function twoLines(text: string, font: PDFFont, size: number, width: number): string[] {
  if (font.widthOfTextAtSize(text, size) <= width) return [text];
  const words = text.split(" ");
  let best = [text];
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const w = Math.max(...pair.map((p) => font.widthOfTextAtSize(p, size)));
    if (w < bestWidth) { best = pair; bestWidth = w; }
  }
  return best;
}

export const LABEL_W = 45;
export const LABEL_H = 40;

/**
 * One label, 45 x 40 mm at scale 1. (x, y) is its lower left corner in points.
 *
 * Only the code sits inside the silver strip. The printer lays scratch coating
 * over exactly that area, so the instruction has to stay above it.
 */
export function drawLabel(kit: Kit, page: PDFPage, l: Label, x: number, y: number, scale = 1) {
  const u = (v: number) => mm(v) * scale;
  const at = (lx: number, ly: number) => ({ x: x + u(lx), y: y + u(LABEL_H - ly) });
  const pt = (v: number) => v * scale;
  const write = (text: string, lx: number, ly: number, size: number, font: PDFFont, color = INK) =>
    page.drawText(text, { ...at(lx, ly), size: pt(size), font, color });

  // 20 mm over 29 squares gives 0.69 mm each, comfortable for a cheap camera.
  drawQr(page, labelUrl(l.token), x + u(2.6), y + u(LABEL_H - 22.6), u(20));

  const tx = 25.2;
  const tw = u(LABEL_W - tx - 2);
  const logoH = 6.4;
  const logoW = (kit.logo.width / kit.logo.height) * logoH;
  page.drawImage(kit.logo, { ...at(tx, 2.6 + logoH), width: u(logoW), height: u(logoH) });
  write("Original", tx + logoW + 1.3, 5.5, 6.6, kit.bold);
  write("Plus", tx + logoW + 1.3, 8.3, 6.6, kit.bold);

  const lines = twoLines(l.product, kit.medium, pt(5.6), tw);
  lines.forEach((line, i) => {
    const f = fitText(line, kit.medium, pt(5.6), tw, pt(4.4));
    page.drawText(f.text, { ...at(tx, 13.4 + i * 2.5), size: f.size, font: kit.medium, color: INK });
  });
  if (l.size) write(l.size.split("·")[0].trim(), tx, 13.4 + lines.length * 2.5, 5.2, kit.regular, SOFT);
  write(l.serial, tx, 22.2, 6.2, kit.bold);

  write("Kwangua hapa, upate namba ya siri", 2.6, 26.4, 5.4, kit.medium);

  const strip = { x: x + u(2.6), y: y + u(LABEL_H - 34.6), w: u(LABEL_W - 5.2), h: u(7) };
  page.drawRectangle({ x: strip.x, y: strip.y, width: strip.w, height: strip.h, color: SILVER });
  for (let i = 2; i < 40; i += 1.6) {
    const top = Math.min(strip.w, u(i));
    page.drawLine({
      start: { x: strip.x + Math.max(0, u(i) - strip.h * 0.4), y: strip.y }, end: { x: strip.x + top, y: strip.y + strip.h },
      thickness: 0.25 * scale, color: SILVER_LINE,
    });
  }
  const code = groupDigits(l.code);
  const codeSize = pt(13);
  const spacing = pt(0.7);
  const codeWidth = kit.bold.widthOfTextAtSize(code, codeSize) + spacing * (code.length - 1);
  let cx = strip.x + (strip.w - codeWidth) / 2;
  for (const ch of code) {
    page.drawText(ch, { x: cx, y: strip.y + strip.h / 2 - codeSize * 0.36, size: codeSize, font: kit.bold, color: INK });
    cx += kit.bold.widthOfTextAtSize(ch, codeSize) + spacing;
  }

  write(VERIFY_HOST, 2.6, 37.9, 5, kit.medium);
  const phoneWidth = kit.medium.widthOfTextAtSize(SUPPORT_PHONE, pt(5));
  page.drawText(SUPPORT_PHONE, { x: x + u(LABEL_W - 2.6) - phoneWidth, y: at(0, 37.9).y, size: pt(5), font: kit.medium, color: INK });
}

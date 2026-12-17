// A QR code for an address, drawn here (uqr makes the grid; nothing is sent anywhere): as an SVG string to show or save,
// and as a printable card, a PNG with the business's name and "Review us on Google" above the code.

import { encode } from "uqr";

/** Quiet zone around the code, in modules: scanners need at least four. */
const QUIET = 4;

/** The code's squares as one SVG path, and the width of its grid with the quiet zone. Level M survives a smudge on a printed card. */
export function qrPath(text: string): { path: string; total: number } {
  const { data, size } = encode(text, { ecc: "M", border: 0 });
  return {
    total: size + QUIET * 2,
    path: data.flatMap((row, y) => row.map((on, x) => (on ? `M${x + QUIET} ${y + QUIET}h1v1h-1z` : ""))).join(""),
  };
}

/** The code for `text` as a standalone SVG, dark squares on white, `px` wide. */
export function qrSvg(text: string, px = 256): string {
  const { path, total } = qrPath(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

/** Wraps `text` into lines no wider than `max` pixels in the canvas's current font. */
function lines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...out, line] : out;
}

/** A card to print or put on a screen: "Review us on Google", the business's name, the code, and what to do with it. */
export async function qrCardPng(address: string, business: string): Promise<Blob> {
  const W = 1200;
  const H = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  const font = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  ctx.font = `700 92px ${font}`;
  ctx.fillText("Review us on Google", W / 2, 190);
  ctx.font = `500 56px ${font}`;
  ctx.fillStyle = "#444";
  lines(ctx, business, W - 200)
    .slice(0, 2)
    .forEach((l, i) => ctx.fillText(l, W / 2, 290 + i * 70));

  const img = new Image();
  const svg = new Blob([qrSvg(address, 900)], { type: "image/svg+xml" });
  const url = URL.createObjectURL(svg);
  try {
    img.src = url;
    await img.decode();
    ctx.drawImage(img, (W - 900) / 2, 440, 900, 900);
  } finally {
    URL.revokeObjectURL(url);
  }
  ctx.fillStyle = "#444";
  ctx.font = `500 48px ${font}`;
  ctx.fillText("Point your phone's camera at the code", W / 2, 1450);
  ctx.fillText("and tell us how we did.", W / 2, 1515);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("The card could not be made."))), "image/png"));
}

/** Saves a file the browser built. */
export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

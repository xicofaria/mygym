import type { ShareScene, ShareSummary } from "@/lib/share-summary";
import { BARBELL, loadSpots } from "./barbell";

/** An Instagram story. Its own controls cover the top and bottom of it. */
const WIDTH = 1080;
const HEIGHT = 1920;
const MARGIN = 90;
const SCALE = (WIDTH - 2 * MARGIN) / BARBELL.width;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  // Plain spaces only: a number stays with its unit.
  for (const word of text.split(" ")) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && ctx.measureText(longer).width <= maxWidth)
      lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Draws a paragraph centred, and returns where the next one can start. */
function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  {
    top,
    size,
    weight,
    color = "#ffffff",
    maxLines = 2,
  }: { top: number; size: number; weight: number; color?: string; maxLines?: number },
): number {
  // The page's own font, whatever name the build gave it.
  const family = getComputedStyle(document.body).fontFamily;
  const maxWidth = WIDTH - 2 * MARGIN;
  let lines: string[];
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    lines = wrap(ctx, text, maxWidth);
    size -= 6;
  } while (
    size > 40 &&
    (lines.length > maxLines ||
      lines.some((line) => ctx.measureText(line).width > maxWidth))
  );
  size += 6;
  ctx.fillStyle = color;
  lines.forEach((line, i) => {
    ctx.fillText(line, WIDTH / 2, top + size * (0.85 + i * 1.08));
  });
  return top + size * 1.08 * lines.length;
}

function stroke(ctx: CanvasRenderingContext2D, draw: () => void) {
  ctx.beginPath();
  draw();
  ctx.stroke();
}

function loadedBarbell(
  ctx: CanvasRenderingContext2D,
  { emoji, count }: ShareScene,
  top: number,
) {
  const { width, y, left, right, sag, plates } = BARBELL;
  ctx.save();
  ctx.translate(MARGIN, top);
  ctx.scale(SCALE, SCALE);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = BARBELL.stroke;
  ctx.lineCap = "round";
  stroke(ctx, () => {
    ctx.moveTo(left, y);
    ctx.quadraticCurveTo(width / 2, y + 2 * sag, right, y);
  });
  for (const { x, half } of plates)
    stroke(ctx, () => {
      ctx.moveTo(x, y - half);
      ctx.lineTo(x, y + half);
    });
  if (count === 0.5) {
    ctx.beginPath();
    ctx.rect(0, 0, loadSpots(count)[0].x, BARBELL.height);
    ctx.clip();
  }
  for (const spot of loadSpots(count)) {
    ctx.font = `${spot.size * 0.82}px sans-serif`;
    ctx.fillText(emoji, spot.x, spot.y);
  }
  ctx.restore();
}

/** The picture to share, drawn on this phone; nothing is sent to the server. */
export async function shareImage(
  summary: ShareSummary,
  scene: ShareScene,
): Promise<File> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#4f46e5";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = "center";

  const quiet = "#e0e7ff";
  const lead = paragraph(ctx, scene.sharedLead, {
    top: 300,
    size: 62,
    weight: 500,
    color: quiet,
  });
  // No line ends in "de", an article or a number.
  const headline = scene.headline.replace(/\b(de|uma?|\d+) /g, "$1\u00a0");
  paragraph(ctx, headline, {
    top: lead + 26,
    size: 148,
    weight: 800,
    maxLines: 3,
  });
  loadedBarbell(ctx, scene, 850);
  let next = 1300;
  if (summary.total)
    next = paragraph(ctx, summary.total, { top: next, size: 78, weight: 700 }) + 12;
  if (summary.tally)
    paragraph(ctx, summary.tally, { top: next, size: 48, weight: 500, color: quiet });
  paragraph(ctx, `Gym Tracker · ${summary.date}`, {
    top: 1480,
    size: 42,
    weight: 500,
    color: quiet,
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Canvas could not be encoded");
  return new File([blob], "treinei.png", { type: "image/png" });
}

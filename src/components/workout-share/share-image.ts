import { unbroken, type ShareScene, type ShareSummary } from "@/lib/share-summary";
import { BARBELL, drawingTop, loadSpots } from "./barbell";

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

/** A piece of the picture: how tall it is, and how to draw it from a given top. */
type Block = { height: number; draw: (top: number) => void };

/** A centred paragraph, shrunk until it fits. */
function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  {
    size,
    weight,
    color = "#ffffff",
    maxLines = 2,
  }: { size: number; weight: number; color?: string; maxLines?: number },
): Block {
  // The page's own font, whatever name the build gave it.
  const family = getComputedStyle(document.body).fontFamily;
  const maxWidth = WIDTH - 2 * MARGIN;
  let font: string;
  let lines: string[];
  do {
    font = `${weight} ${size}px ${family}`;
    ctx.font = font;
    lines = wrap(ctx, text, maxWidth);
    size -= 6;
  } while (
    size > 40 &&
    (lines.length > maxLines ||
      lines.some((line) => ctx.measureText(line).width > maxWidth))
  );
  size += 6;
  return {
    height: size * 1.08 * lines.length,
    draw(top) {
      ctx.font = font;
      ctx.fillStyle = color;
      lines.forEach((line, i) => {
        ctx.fillText(line, WIDTH / 2, top + size * (0.85 + i * 1.08));
      });
    },
  };
}

function stroke(ctx: CanvasRenderingContext2D, draw: () => void) {
  ctx.beginPath();
  draw();
  ctx.stroke();
}

function loadedBarbell(
  ctx: CanvasRenderingContext2D,
  { emoji, count }: ShareScene,
): Block {
  const { width, height, y, left, right, sag, plates } = BARBELL;
  const start = drawingTop(count);
  return {
    height: (height - start) * SCALE,
    draw(top) {
  ctx.save();
  ctx.translate(MARGIN, top);
  ctx.scale(SCALE, SCALE);
  ctx.translate(0, -start);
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
    },
  };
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
  // No line ends in "de", an article or a number.
  const headline = scene.headline.replace(/\b(de|uma?|\d+) /g, "$1\u00a0");
  /** Each block with the space above it. */
  const blocks: [number, Block][] = [
    [0, paragraph(ctx, scene.sharedLead, { size: 62, weight: 500, color: quiet })],
    [26, paragraph(ctx, headline, { size: 148, weight: 800, maxLines: 3 })],
    [40, loadedBarbell(ctx, scene)],
  ];
  if (summary.total)
    blocks.push([30, paragraph(ctx, summary.total, { size: 78, weight: 700 })]);
  if (summary.tally)
    blocks.push([12, paragraph(ctx, unbroken(summary.tally), { size: 48, weight: 500, color: quiet })]);
  blocks.push([
    80,
    paragraph(ctx, `Gym Tracker · ${summary.date}`, { size: 42, weight: 500, color: quiet }),
  ]);
  // Centred as one, so that a short title leaves no hole in the middle.
  let top = (HEIGHT - blocks.reduce((sum, [gap, block]) => sum + gap + block.height, 0)) / 2;
  for (const [gap, block] of blocks) {
    top += gap;
    block.draw(top);
    top += block.height;
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Canvas could not be encoded");
  return new File([blob], "treinei.png", { type: "image/png" });
}

/**
 * The app's own barbell with something on it, in units of a 320 × 150 drawing.
 * The card draws it as SVG and the shared picture on a canvas.
 */
export const BARBELL = {
  width: 320,
  height: 150,
  /** Height of the bar at its ends; it sags in the middle under the load. */
  y: 104,
  left: 14,
  right: 306,
  sag: 14,
  stroke: 9,
  plates: [
    { x: 27, half: 17 },
    { x: 43, half: 34 },
    { x: 277, half: 34 },
    { x: 293, half: 17 },
  ],
} as const;

const LOAD_WIDTH = 204;
const MAX_SIZE = 92;

/** Where each emoji stands on the bent bar, by its centre and baseline. */
export function loadSpots(count: number): { x: number; y: number; size: number }[] {
  const pieces = Math.ceil(count);
  // Only its left half is drawn, and that is what has to be in the middle.
  const isHalf = count === 0.5;
  const size = Math.min(MAX_SIZE, LOAD_WIDTH / pieces);
  const middle = BARBELL.width / 2;
  const reach = (BARBELL.right - BARBELL.left) / 2;
  return Array.from({ length: pieces }, (_, i) => {
    const x = middle + (i - (pieces - 1) / 2) * size + (isHalf ? size / 4 : 0);
    const sag = BARBELL.sag * (1 - ((x - middle) / reach) ** 2);
    return { x, y: BARBELL.y + sag - BARBELL.stroke / 2 - size * 0.13, size };
  });
}

/** Where the drawing really starts: small things on the bar leave the top of it empty. */
export function drawingTop(count: number): number {
  const plates = BARBELL.plates.map(({ half }) => BARBELL.y - half - BARBELL.stroke / 2);
  const load = loadSpots(count).map(({ y, size }) => y - size * 0.82);
  return Math.min(...plates, ...load);
}

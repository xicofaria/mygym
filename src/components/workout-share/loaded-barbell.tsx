import { BARBELL, drawingTop, loadSpots } from "./barbell";
import styles from "./loaded-barbell.module.css";

const { width, height, y, left, right, sag, stroke, plates } = BARBELL;

export function LoadedBarbell({ emoji, count }: { emoji: string; count: number }) {
  const top = drawingTop(count);
  return (
    <svg
      viewBox={`0 ${top} ${width} ${height - top}`}
      // The load falls in from above the drawing.
      className="w-full overflow-visible"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round">
        <path
          className={styles.bar}
          style={{ transformOrigin: `0 ${y}px` }}
          vectorEffect="non-scaling-stroke"
          d={`M${left} ${y}Q${width / 2} ${y + 2 * sag} ${right} ${y}`}
        />
        {plates.map(({ x, half }) => (
          <path key={x} d={`M${x} ${y - half}V${y + half}`} />
        ))}
      </g>
      <g className={styles.load}>
        {loadSpots(count).map((spot) => (
          <text
            key={spot.x}
            x={spot.x}
            y={spot.y}
            fontSize={spot.size * 0.82}
            textAnchor="middle"
            style={count === 0.5 ? { clipPath: "inset(0 50% 0 0)" } : undefined}
          >
            {emoji}
          </text>
        ))}
      </g>
    </svg>
  );
}

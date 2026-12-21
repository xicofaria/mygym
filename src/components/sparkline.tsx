const WIDTH = 100;
const HEIGHT = 28;
const PADDING = 3;

/**
 * Tiny trend line drawn as plain SVG (no chart library, no client JS).
 * Points are placed by date, so an irregular rhythm does not bend the slope.
 * Stretches to the width of its container and inherits `currentColor`.
 */
export function Sparkline({
  points,
  className = "",
}: {
  points: readonly { date: string; value: number }[];
  className?: string;
}) {
  if (points.length === 0) return null;

  const values = points.map((point) => point.value);
  const times = points.map((point) => Date.parse(point.date));
  const start = times[0];
  const duration = times[times.length - 1] - start;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const usable = HEIGHT - PADDING * 2;
  const y = (value: number) => PADDING + (1 - (value - min) / span) * usable;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      className={`h-7 w-full ${className}`}
      aria-hidden="true"
    >
      {duration === 0 ? (
        <circle cx={WIDTH / 2} cy={HEIGHT / 2} r={2} fill="currentColor" />
      ) : (
        <polyline
          points={values
            .map((value, index) => {
              const x = ((times[index] - start) / duration) * WIDTH;
              return `${x.toFixed(1)},${y(value).toFixed(1)}`;
            })
            .join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

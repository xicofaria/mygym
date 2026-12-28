/** Mirrors the dashboard: header, today, nutritionist, week, two stats, calendar. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar o Início…</span>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="skeleton h-7 w-24" />
        <div className="skeleton h-11 w-40 rounded-xl" />
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="card flex flex-col gap-3">
            <div className="skeleton h-5 w-16" />
            <div className="skeleton h-11 w-full" />
            <div className="skeleton h-20 w-full" />
          </div>

          <div className="card flex flex-col gap-2">
            <div className="skeleton h-5 w-40" />
            <div className="skeleton h-4 w-2/3" />
          </div>

          <div className="card flex flex-col gap-3">
            <div className="skeleton h-5 w-32" />
            <div className="skeleton h-10 w-2/3" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[0, 1].map((i) => (
              <div key={i} className="card flex flex-col gap-2">
                <div className="skeleton h-3 w-3/4" />
                <div className="skeleton h-6 w-1/2" />
              </div>
            ))}
          </div>
        </div>
          <div className="card flex flex-col gap-3">
            <div className="skeleton h-4 w-32" />
            <div className="skeleton h-44 w-full" />
          </div>
      </div>
    </div>
  );
}

/** Mirrors /workouts: header with actions, calendar and compact rows. */
export default function Loading() {
  return (
    <div
      data-wide
      className="flex flex-col gap-4"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">A carregar os teus treinos…</span>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div className="skeleton h-7 w-36" />
          <div className="skeleton h-4 w-52" />
        </div>
        <div className="skeleton h-11 w-24 rounded-xl" />
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="card flex flex-col gap-3 p-3">
          <div className="skeleton mx-auto my-3 h-4 w-36" />
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }, (_, i) => (
              <div
                key={i}
                className={`skeleton aspect-square w-full ${i < 7 ? "" : "max-lg:hidden"}`}
              />
            ))}
          </div>
        </div>
        <div className="card flex flex-col gap-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="skeleton h-4 w-2/5" />
              <div className="skeleton h-3 w-4/5" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

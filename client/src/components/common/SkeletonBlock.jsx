export function SkeletonBlock({ className = 'h-4 w-full', rounded = 'rounded-sm' }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-slate-200/80 animate-pulse ${rounded} ${className}`}
    />
  );
}

export function SkeletonCard({ lines = 3, className = '' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat data"
      className={`bg-surface border border-hairline rounded-lg p-5 space-y-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-4">
        <SkeletonBlock className="h-5 w-44" rounded="rounded-sm" />
        <SkeletonBlock className="h-5 w-24" rounded="rounded-sm" />
      </div>
      <div className="space-y-2 pt-1">
        {Array.from({ length: lines }).map((_, idx) => (
          <SkeletonBlock
            key={idx}
            className={`h-3.5 ${idx === lines - 1 ? 'w-3/5' : 'w-full'}`}
          />
        ))}
      </div>
      <span className="sr-only">Memuat data...</span>
    </div>
  );
}

export function SkeletonTable({ rows = 4, className = '' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat tabel"
      className={`bg-surface border border-hairline rounded-lg overflow-hidden ${className}`}
    >
      <div className="bg-elevated border-b border-hairline px-4 py-3 flex gap-4">
        <SkeletonBlock className="h-3.5 w-28" />
        <SkeletonBlock className="h-3.5 w-40" />
        <SkeletonBlock className="h-3.5 w-24 ml-auto" />
      </div>
      <div className="divide-y divide-hairline">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="px-4 py-3 flex items-center gap-4">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-3.5 w-48" />
            <SkeletonBlock className="h-5 w-20 ml-auto" />
          </div>
        ))}
      </div>
      <span className="sr-only">Memuat data tabel...</span>
    </div>
  );
}

export default SkeletonBlock;

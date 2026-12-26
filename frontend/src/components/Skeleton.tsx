export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3 animate-pulse">
      <div className="h-4 w-1/3 rounded bg-zinc-800" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3 w-full rounded bg-zinc-800/70" />
      ))}
    </div>
  );
}

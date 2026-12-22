// Shown instantly while a screen loads on the server: its outline, shimmering.
export default function Loading() {
  return (
    <div className="space-y-5 px-5 pt-6" aria-busy="true">
      <div>
        <div className="skeleton h-7 w-40 rounded-full" />
        <div className="skeleton mt-3 h-1 w-8 rounded-full" />
      </div>
      <div className="skeleton h-40 rounded-[var(--radius-card)]" />
      <div className="grid grid-cols-3 gap-3">
        <div className="skeleton h-20 rounded-2xl" />
        <div className="skeleton h-20 rounded-2xl" />
        <div className="skeleton h-20 rounded-2xl" />
      </div>
      <div className="skeleton h-28 rounded-[var(--radius-card)]" />
    </div>
  );
}

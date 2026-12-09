export default function RouteLoading() {
  return (
    <div className="space-y-4">
      <div className="h-12 animate-pulse rounded-2xl border border-[#DCEBF0] bg-white/90" />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-2xl border border-[#DCEBF0] bg-white/90 lg:col-span-4" />
        <div className="h-72 animate-pulse rounded-2xl border border-[#DCEBF0] bg-white/90 lg:col-span-8" />
      </div>
    </div>
  );
}

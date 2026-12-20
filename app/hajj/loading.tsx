export default function HajjLoading() {
  return (
    <div className="w-full min-h-screen bg-slate-50 animate-pulse">
      {/* Squelette mobile natif */}
      <div className="md:hidden pb-24">
        <div className="bg-white border-b border-slate-100 px-5 pt-5 pb-4 flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="h-6 w-36 rounded-xl bg-slate-200/80" />
            <div className="h-3 w-48 rounded-lg bg-slate-100" />
          </div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-slate-100" />
            <div className="w-9 h-9 rounded-full bg-slate-200/70" />
          </div>
        </div>

        <div className="px-4 pt-4 space-y-3.5">
          <div className="h-28 rounded-3xl bg-slate-200/75" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-24 rounded-2xl bg-white border border-slate-100 p-4 space-y-2">
              <div className="h-4 w-16 rounded-md bg-slate-200/70" />
              <div className="h-7 w-20 rounded-lg bg-slate-200/90" />
            </div>
            <div className="h-24 rounded-2xl bg-white border border-slate-100 p-4 space-y-2">
              <div className="h-4 w-16 rounded-md bg-slate-200/70" />
              <div className="h-7 w-20 rounded-lg bg-slate-200/90" />
            </div>
          </div>
          <div className="h-12 rounded-2xl bg-white border border-slate-100" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-100 p-3.5 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-200/80 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded-md bg-slate-200/80" />
                <div className="h-3 w-1/2 rounded-md bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Squelette desktop */}
      <div className="hidden md:block p-8 space-y-6 max-w-7xl mx-auto">
        <div className="h-12 w-72 rounded-2xl bg-slate-200/80" />
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-slate-100" />
          ))}
        </div>
        <div className="h-96 rounded-3xl bg-white border border-slate-100" />
      </div>
    </div>
  )
}

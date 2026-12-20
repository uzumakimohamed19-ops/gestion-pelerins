export default function AgenceLoading() {
  return (
    <div className="w-full min-h-screen bg-[#FBFBFB] dark:bg-[#000000] animate-pulse">
      <div className="md:hidden pb-24">
        <div className="bg-slate-200/60 dark:bg-[#1C1C1E] px-5 pt-6 pb-10 rounded-b-[2.2rem] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-300/60 dark:bg-[#2C2C2E]" />
              <div className="space-y-1.5">
                <div className="h-3 w-24 rounded bg-slate-300/60 dark:bg-[#2C2C2E]" />
                <div className="h-4 w-32 rounded bg-slate-300/80 dark:bg-[#2C2C2E]" />
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-slate-300/60 dark:bg-[#2C2C2E]" />
          </div>
          <div className="h-9 w-44 rounded-xl bg-slate-300/70 dark:bg-[#2C2C2E]" />
        </div>

        <div className="px-4 pt-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="h-24 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-100 dark:border-[#2C2C2E]" />
            <div className="h-24 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-100 dark:border-[#2C2C2E]" />
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-100 dark:border-[#2C2C2E]" />
          ))}
        </div>
      </div>

      <div className="hidden md:block p-8 space-y-6">
        <div className="h-12 w-64 rounded-2xl bg-slate-200/70 dark:bg-[#1C1C1E]" />
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-100 dark:border-[#2C2C2E]" />
          ))}
        </div>
        <div className="h-80 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-100 dark:border-[#2C2C2E]" />
      </div>
    </div>
  )
}

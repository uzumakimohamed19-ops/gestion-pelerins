'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { HAJJ_CURRENCIES, type HajjCurrency, type HajjCurrencyFilter } from '@/lib/hajjCurrency'
import { hapticTap } from '@/lib/nativeHaptics'

type CurrencyTabsProps<T extends HajjCurrency | HajjCurrencyFilter> = {
  value: T
  onChange: (value: T) => void
  includeAll?: boolean
  counts?: Partial<Record<HajjCurrency, number>>
  totalCount?: number
  size?: 'sm' | 'md'
  className?: string
  variant?: 'default' | 'hero'
}

export function HajjCurrencyTabs<T extends HajjCurrency | HajjCurrencyFilter>({
  value,
  onChange,
  includeAll = false,
  counts,
  totalCount,
  size = 'md',
  className = '',
  variant = 'default',
}: CurrencyTabsProps<T>) {
  const isHero = variant === 'hero'
  const pad = size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'

  const containerRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [slider, setSlider] = useState<{ x: number; y: number; w: number; h: number; ready: boolean }>({
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    ready: false,
  })

  useLayoutEffect(() => {
    const measure = () => {
      const btn = btnRefs.current[String(value)]
      if (!btn) return
      setSlider({
        x: btn.offsetLeft,
        y: btn.offsetTop,
        w: btn.offsetWidth,
        h: btn.offsetHeight,
        ready: true,
      })
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro && containerRef.current) ro.observe(containerRef.current)
    window.addEventListener('resize', measure, { passive: true })
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [value, includeAll, counts, totalCount, size])

  const activePillBg = isHero
    ? 'bg-white shadow-sm'
    : value === 'ALL'
      ? 'bg-slate-900 dark:bg-[#2563EB] shadow-sm dark:shadow-none'
      : value === 'EUR'
        ? 'bg-emerald-600 dark:bg-[#2563EB] shadow-sm dark:shadow-none'
        : value === 'USD'
          ? 'bg-amber-600 dark:bg-[#2563EB] shadow-sm dark:shadow-none'
          : 'bg-blue-600 dark:bg-[#2563EB] shadow-sm dark:shadow-none'

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl border ${
        isHero
          ? 'bg-white/15 border-white/20 backdrop-blur-md'
          : 'bg-white border-slate-200/90 shadow-xs'
      } ${className}`}
    >
      {/* Curseur pilule glissant GPU 220ms */}
      {slider.ready && slider.w > 0 && (
        <span
          aria-hidden="true"
          className={`absolute top-0 left-0 rounded-xl pointer-events-none transition-[transform,width,height,background-color] duration-220 ease-[cubic-bezier(0.32,0.72,0,1)] ${activePillBg}`}
          style={{
            width: `${slider.w}px`,
            height: `${slider.h}px`,
            transform: `translate3d(${slider.x}px, ${slider.y}px, 0)`,
            willChange: 'transform, width',
          }}
        />
      )}

      {includeAll && (
        <button
          ref={(el) => {
            btnRefs.current.ALL = el
          }}
          type="button"
          onClick={() => {
            if (value !== 'ALL') hapticTap()
            onChange('ALL' as T)
          }}
          className={`relative z-10 ${pad} rounded-xl font-black uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            value === 'ALL'
              ? isHero
                ? 'text-blue-700'
                : 'text-white'
              : isHero
                ? 'text-blue-100 hover:bg-white/10'
                : 'text-slate-500 hover:text-slate-800 dark:text-[#9AA3B2] dark:hover:text-[#F1F5F9]'
          }`}
        >
          <span>Toutes</span>
          {typeof totalCount === 'number' && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                value === 'ALL'
                  ? isHero
                    ? 'bg-blue-50 text-blue-700'
                    : 'bg-white/20 text-white'
                  : isHero
                    ? 'bg-white/15 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-[#1E222B] dark:text-[#9AA3B2]'
              }`}
            >
              {totalCount}
            </span>
          )}
        </button>
      )}

      {HAJJ_CURRENCIES.map((cur) => {
        const active = value === cur.code
        const count = counts?.[cur.code]
        return (
          <button
            key={cur.code}
            ref={(el) => {
              btnRefs.current[cur.code] = el
            }}
            type="button"
            onClick={() => {
              if (!active) hapticTap()
              onChange(cur.code as T)
            }}
            className={`relative z-10 ${pad} rounded-xl font-black uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              active
                ? isHero
                  ? 'text-blue-700'
                  : 'text-white'
                : isHero
                  ? 'text-blue-100 hover:bg-white/10'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#9AA3B2] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <span>{cur.shortLabel}</span>
            {typeof count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                  active
                    ? isHero
                      ? 'bg-blue-50 text-blue-700'
                      : 'bg-white/20 text-white'
                    : isHero
                      ? 'bg-white/15 text-white'
                      : 'bg-slate-100 text-slate-500 dark:bg-[#1E222B] dark:text-[#9AA3B2]'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

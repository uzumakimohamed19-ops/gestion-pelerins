'use client'

import React, { useLayoutEffect, useRef, useState } from 'react'
import { hapticTap } from '@/lib/nativeHaptics'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  badge?: number | string
}

interface SlidingSegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'md'
  variant?: 'pill' | 'pill-blue'
}

/**
 * Contrôle segmenté natif iOS avec curseur pilule glissant sur le GPU (220ms).
 */
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'sm',
  variant = 'pill',
}: SlidingSegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [indicator, setIndicator] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  })

  useLayoutEffect(() => {
    const measure = () => {
      const container = containerRef.current
      const activeBtn = btnRefs.current[value]
      if (!container || !activeBtn) return
      setIndicator({
        x: activeBtn.offsetLeft,
        w: activeBtn.offsetWidth,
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
  }, [value, options])

  const pad = size === 'sm' ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-xs'
  const pillBg =
    variant === 'pill-blue'
      ? 'bg-[#2563EB]'
      : 'bg-slate-900 dark:bg-[#2563EB]'

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center p-1 rounded-full bg-slate-100/90 dark:bg-[#161920] border border-slate-200/70 dark:border-[#242935] select-none ${className}`}
    >
      {/* Curseur glissant GPU */}
      {indicator.ready && indicator.w > 0 && (
        <span
          aria-hidden="true"
          className={`absolute top-1 bottom-1 left-0 rounded-full ${pillBg} transition-[transform,width] duration-220 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-none`}
          style={{
            width: `${indicator.w}px`,
            transform: `translate3d(${indicator.x}px, 0, 0)`,
            willChange: 'transform, width',
          }}
        />
      )}

      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el
            }}
            type="button"
            onClick={() => {
              if (opt.value !== value) {
                hapticTap()
                onChange(opt.value)
              }
            }}
            className={`relative z-10 ${pad} rounded-full font-bold transition-colors duration-150 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-1 ${
              active
                ? 'text-white'
                : 'text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-[#F1F5F9]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 dark:bg-[#1E222B] text-slate-500 dark:text-[#737D8F]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

"use client"

import { ChevronDown } from "lucide-react"

/** A native select in the studio's chip style (keyboard and screen-reader friendly for free). */
export function Select<T extends string>({ value, onChange, options, label, icon, className = "" }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; icon?: React.ReactNode; className?: string }) {
  return (
    <label title={label} className={`chip cursor-pointer pr-7 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue ${className}`}>
      {icon}
      <span className="max-w-[180px] truncate">{options.find((o) => o.value === value)?.label ?? value}</span>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5" />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-paper-2 text-ink">
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

"use client"

import { Check, Info, TriangleAlert } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { Close } from "@/components/ui/Close"

const ICON = { ok: Check, info: Info, error: TriangleAlert }

export function Toasts() {
  const toasts = useApp((s) => s.toasts)
  const dismiss = useApp((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed right-4 top-16 z-[100] flex w-[min(380px,calc(100vw-40px))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.tone]
        return (
          <div key={t.id} data-leaving={t.leaving} className="toast pointer-events-auto flex items-start gap-3 rounded-2xl border border-[var(--line-strong)] bg-paper-3 px-4 py-3 text-sm leading-6 text-ink shadow-[var(--lift-high)]">
            <Icon className={`mt-1 size-4 shrink-0 ${t.tone === "error" ? "text-act" : "text-blue"}`} aria-hidden />
            <p className="flex-1">{t.text}</p>
            <Close small label="Dismiss" className="-mr-1.5" onClick={() => dismiss(t.id)} />
          </div>
        )
      })}
    </div>
  )
}

"use client"

import { X } from "lucide-react"
import { useApp } from "@/lib/app-state"

export function Toasts() {
  const { toasts, dismiss } = useApp()
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(380px,calc(100vw-40px))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          data-kind={t.tone === "error" ? "image" : t.tone === "ok" ? "video" : "chat"}
          className="on-kind rise pointer-events-auto flex items-start gap-3 rounded-2xl bg-(--kind) px-4 py-3 text-sm font-medium leading-6 text-on shadow-[var(--lift-high)]"
        >
          <p className="flex-1">{t.text}</p>
          <button onClick={() => dismiss(t.id)} className="-mr-1 rounded-lg p-1 text-on hover:bg-on/15" aria-label="Dismiss">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}

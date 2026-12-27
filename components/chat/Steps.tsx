"use client"

/** What the assistant did on the way to a reply, and what it needs a yes for. */
import { useState } from "react"
import { Blocks, Check, Globe, ImageIcon, Link2, Loader2, X } from "lucide-react"
import type { Ask, Step } from "@/lib/store"

const ICON = { search: Globe, read: Link2, image: ImageIcon, app: Blocks }

export function Steps({ steps, live }: { steps: Step[]; live: boolean }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-1.5" aria-label="Done on the way">
      {steps.map((s, i) => {
        const Icon = ICON[s.tool] ?? Blocks
        const now = live && i === steps.length - 1
        const inside = (
          <>
            {now ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <Icon className="size-3.5 shrink-0" />}
            <span className="truncate">{s.text}</span>
          </>
        )
        const look = "pop inline-flex h-8 max-w-72 items-center gap-1.5 rounded-lg bg-blue/12 px-2.5 text-[13px] text-blue"
        return (
          <li key={i} className="max-w-full">
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer" className={`${look} transition-colors hover:bg-blue/20`}>
                {inside}
              </a>
            ) : (
              <span className={look}>{inside}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const words = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v, null, 1))

export function AskCard({ ask, onAnswer }: { ask: Ask; onAnswer: (allow: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const answer = async (allow: boolean) => {
    setBusy(true)
    try {
      await onAnswer(allow)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label={`${ask.app}: ${ask.tool}`} className="rise my-3 max-w-xl rounded-2xl bg-paper-2 p-4 shadow-[inset_0_0_0_1px_var(--line-strong)]">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold">
        <Blocks className="size-4 text-blue" /> {ask.app}: {ask.tool}
      </h3>
      <dl className="mt-3 max-h-64 space-y-2 overflow-y-auto text-[14px] leading-5 scroll-thin">
        {Object.entries(ask.args).map(([k, v]) => (
          <div key={k} className="grid gap-x-3 sm:grid-cols-[120px_1fr]">
            <dt className="text-[var(--muted)]">{k}</dt>
            <dd className="whitespace-pre-wrap break-words text-ink">{words(v)}</dd>
          </div>
        ))}
      </dl>
      {ask.state === "waiting" ? (
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-primary !h-9" disabled={busy} onClick={() => answer(true)}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Allow
          </button>
          <button type="button" className="btn-ghost !h-9" disabled={busy} onClick={() => answer(false)}>
            <X className="size-4" /> Don&apos;t
          </button>
        </div>
      ) : (
        <p className={`mt-3 text-[14px] font-medium ${ask.state === "done" ? "text-blue" : "text-[var(--muted)]"}`}>{ask.state === "done" ? "Done" : ask.state === "no" ? "Not done" : `It didn't work. ${ask.result ?? ""}`}</p>
      )}
    </section>
  )
}

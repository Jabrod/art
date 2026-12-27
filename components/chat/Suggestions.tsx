"use client"

import { AppWindow, AudioLines, Clapperboard, FileText, LayoutTemplate, SquareTerminal, type LucideIcon } from "lucide-react"
import { pub } from "@/lib/app-state"
import { ARTWORK } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"

interface Suggestion {
  /** what fills the composer */
  text: string
  title?: string
  line: string
  icon?: LucideIcon
  picture?: string
}

const lines = (icon: LucideIcon, ...all: string[]) => all.map((text) => ({ text, line: text, icon }))

const SUGGESTIONS: Record<StudioKind, Suggestion[]> = {
  chat: [
    { icon: AppWindow, title: "Build an app", line: "Split a bill with friends", text: "Build an app that splits a bill between friends, with a tip slider" },
    { icon: LayoutTemplate, title: "Design a page", line: "A neighbourhood bakery", text: "Design a web page for a neighbourhood bakery" },
    { icon: SquareTerminal, title: "Write code", line: "Totals from a CSV", text: "Write a Python program that reads a CSV of sales and prints the total for each month" },
    { icon: FileText, title: "Write a document", line: "A one-page launch plan", text: "Write a one-page launch plan for a small product" },
  ],
  image: ARTWORK.map((a) => ({ text: a.prompt, line: a.prompt, picture: a.src })),
  video: lines(Clapperboard, "Slow push over clouds at dusk", "One red car on a desert road at sunset", "Rain on a night street, seen from a window", "A paper boat drifting down a stream, close up"),
  audio: lines(AudioLines, "Every great story starts with a single frame.", "Doors open at seven. Bring a friend.", "Take a breath. Now begin again.", "Good morning. Here is what's new today."),
}

/** Things to try, for the kind being made. Two by two, so changing kind moves nothing else. */
export function Suggestions({ kind, onPick }: { kind: StudioKind; onPick: (kind: StudioKind, text: string) => void }) {
  return (
    <div key={kind} role="group" aria-label="Suggestions" className="rise mt-4 grid gap-2 sm:grid-cols-2">
      {SUGGESTIONS[kind].map((s) => (
        <button
          key={s.text}
          type="button"
          onClick={() => onPick(kind, s.text)}
          className="group flex h-[60px] min-w-0 items-center gap-3 rounded-2xl bg-paper-2 p-2 pr-4 text-left shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,transform] hover:bg-paper-3 active:scale-[0.985]"
        >
          {s.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pub(s.picture)} alt="" className="h-11 w-16 shrink-0 rounded-xl object-cover" />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink/[0.07] text-(--kind) transition-colors group-hover:bg-ink/[0.12]">{s.icon && <s.icon className="size-5" aria-hidden />}</span>
          )}
          <span className="min-w-0 text-[13.5px] leading-5">
            {s.title && <span className="block font-medium text-ink">{s.title}</span>}
            <span className={s.title ? "block truncate text-[12.5px] text-[var(--muted)]" : "line-clamp-2 text-ink/90"}>{s.line}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

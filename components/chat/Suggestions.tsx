"use client"

import { pub } from "@/lib/app-state"
import { ARTWORK } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"
import { AppArt, Boat, Clouds, CodeArt, DocArt, PageArt, Rain, Road, SheetArt, SlidesArt, Voice } from "./SuggestionArt"

interface Suggestion {
  /** what fills the composer */
  text: string
  label: string
  art?: React.ReactNode
  picture?: string
}

const said = (art: React.ReactNode, text: string): Suggestion => ({ art, text, label: text })

const SUGGESTIONS: Record<StudioKind, Suggestion[]> = {
  chat: [
    { label: "App", art: <AppArt />, text: "Build an app that splits a bill between friends, with a tip slider" },
    { label: "Web page", art: <PageArt />, text: "Design a web page for a neighbourhood bakery" },
    { label: "Document", art: <DocArt />, text: "Write a one-page launch plan for a small product, as a document" },
    { label: "Slides", art: <SlidesArt />, text: "Make slides that pitch a neighbourhood bakery to a landlord" },
    { label: "Spreadsheet", art: <SheetArt />, text: "Make a spreadsheet of a monthly budget for two people sharing a flat" },
    { label: "Code", art: <CodeArt />, text: "Write a Python program that reads a CSV of sales and prints the total for each month" },
  ],
  image: ARTWORK.map((a) => ({ text: a.prompt, label: a.prompt, picture: a.src })),
  video: [said(<Clouds />, "Slow push over clouds at dusk"), said(<Road />, "One red car on a desert road at sunset"), said(<Rain />, "Rain on a night street, seen from a window"), said(<Boat />, "A paper boat drifting down a stream, close up")],
  audio: [
    said(<Voice of={[18, 34, 62, 88, 70, 44, 80, 96, 58, 30, 52, 76, 40, 22]} />, "Every great story starts with a single frame."),
    said(<Voice of={[40, 72, 90, 52, 24, 12, 36, 84, 98, 74, 46, 60, 30, 14]} />, "Doors open at seven. Bring a friend."),
    said(<Voice of={[12, 22, 38, 50, 58, 50, 36, 16, 10, 24, 46, 62, 48, 20]} />, "Take a breath. Now begin again."),
    said(<Voice of={[60, 92, 74, 48, 82, 66, 28, 54, 88, 70, 90, 56, 34, 18]} />, "Good morning. Here is what's new today."),
  ],
}

/** Things to try, for the kind being made, each shown as what comes out. Every kind takes the same room. */
export function Suggestions({ kind, onPick }: { kind: StudioKind; onPick: (kind: StudioKind, text: string) => void }) {
  const chat = kind === "chat"
  return (
    <div key={kind} role="group" aria-label="Suggestions" className={`rise mt-3 grid gap-2 ${chat ? "grid-cols-3 lg:grid-cols-6" : "grid-cols-2 lg:grid-cols-4"}`}>
      {SUGGESTIONS[kind].map((s) => (
        <button
          key={s.text}
          type="button"
          title={s.text}
          onClick={() => onPick(kind, s.text)}
          className="tile group flex h-[116px] min-w-0 flex-col overflow-hidden rounded-[18px] bg-black text-left shadow-[inset_0_0_0_1px_var(--line)] transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_1px_var(--line-strong),var(--lift)] active:scale-[0.98] lg:h-[136px]"
        >
          <span aria-hidden className="relative m-1 min-h-0 flex-1 overflow-hidden rounded-[14px]">
            {s.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pub(s.picture)} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            ) : (
              s.art
            )}
          </span>
          <span className={`px-3 pb-2.5 pt-1 text-ink/90 transition-colors group-hover:text-ink ${chat ? "truncate text-[13.5px] font-medium" : "truncate text-[13px]"}`}>{s.label}</span>
        </button>
      ))}
    </div>
  )
}

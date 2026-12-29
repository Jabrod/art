"use client"

/** One request for media in a chat, and what came back: big, with where it can go next. */
import { memo } from "react"
import { Download, Loader2, RotateCcw, Scissors } from "lucide-react"
import type { AssetRef } from "@/lib/board"
import { editorHref } from "@/lib/editor"
import { KIND } from "@/lib/kinds"
import { downloadAsset } from "@/lib/media"
import type { Making } from "@/lib/making"
import { plain } from "@/lib/places"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { AudioPlayer } from "@/components/ui/AudioPlayer"
import { MediaCard } from "@/components/studio/MediaCard"

export const MediaTurn = memo(function MediaTurn({ making: m, fresh, onRetry, onReuse, onAdd, onView }: { making: Making; /** just asked for, so it arrives rather than being there */ fresh?: boolean; onRetry: (m: Making) => void; onReuse: (m: Making) => void; onView: (a: AssetRef & { prompt?: string }, all: (AssetRef & { prompt?: string })[]) => void; onAdd?: (assets: AssetRef[], prompt: string) => void }) {
  const view = (a: AssetRef) => onView({ ...a, prompt: m.prompt }, m.assets.map((x) => ({ ...x, prompt: m.prompt })))
  const Icon = KIND[m.kind].icon
  const ratio = (m.aspect ?? (m.kind === "video" ? "16:9" : "1:1")).split(":").map(Number)
  const tall = ratio[1] > ratio[0]
  const grid = m.kind === "audio" ? "max-w-lg" : m.count > 1 ? "grid grid-cols-2 gap-2" : tall ? "max-w-[min(400px,80%)]" : ratio[0] === ratio[1] ? "max-w-[560px]" : ""
  const single = m.assets.length === 1 ? m.assets[0] : null
  return (
    <div data-kind={m.kind} className={`mb-10 ${fresh ? "rise" : ""}`}>
      <div className="mb-4 flex justify-end">
        <div className="flex max-w-[85%] items-start gap-2 whitespace-pre-wrap rounded-3xl rounded-br-lg bg-paper-3 px-4 py-2.5 text-[15px] leading-6 text-ink">
          <Icon className="mt-1 size-4 shrink-0 text-(--kind)" aria-hidden />
          <span className="min-w-0 break-words">{plain(m.prompt)}</span>
        </div>
      </div>
      {m.status === "error" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--line-strong)] bg-paper-2 px-4 py-3 text-[14px] leading-6" role="alert">
          <p className="min-w-0 flex-1 text-ink">{m.error}</p>
          <button className="btn-primary !h-9" onClick={() => onRetry(m)}>
            <RotateCcw className="size-3.5" /> Try again
          </button>
        </div>
      ) : (
        <>
          <div className={grid}>
            {m.status === "working"
              ? Array.from({ length: m.count }, (_, i) => (
                  <div key={i} className="generating grid place-items-center rounded-2xl" style={m.kind === "audio" ? { height: 62 } : { aspectRatio: `${ratio[0]} / ${ratio[1]}` }} role="status" aria-label={`Making your ${KIND[m.kind].label.toLowerCase()}`}>
                    <Loader2 className="size-5 animate-spin text-ink/80" />
                  </div>
                ))
              : m.assets.map((a) => (m.kind === "audio" ? <VoiceClip key={a.id} asset={a} label={m.prompt} /> : <MediaCard key={a.id} asset={a} bare develop={fresh} onOpen={() => view(a)} onEdit={a.url.startsWith("idb:") ? undefined : () => view(a)} />))}
          </div>
          {m.status === "done" && (
            <div className={`mt-2.5 flex flex-wrap items-center gap-1.5 ${fresh ? "rise" : ""}`}>
              {onAdd ? (
                <button className="btn-ghost" onClick={() => onAdd(m.assets, m.prompt)}>
                  Add to board
                </button>
              ) : (
                <BoardPicker items={() => m.assets.map((asset, i) => ({ asset, prompt: i === 0 ? m.prompt : undefined }))} className="btn-ghost" />
              )}
              {single && !single.url.startsWith("idb:") && (
                <a className="btn-ghost" href={editorHref(single)}>
                  <Scissors className="size-3.5" /> Open in Editor
                </a>
              )}
              <button className="icon-btn !size-9" onClick={() => m.assets.forEach((a, i) => setTimeout(() => downloadAsset(a), i * 400))} aria-label="Download" title="Download">
                <Download className="size-4" />
              </button>
              {!m.edit && (
                <button className="icon-btn !size-9" onClick={() => onReuse(m)} aria-label="Use this prompt again" title="Use this prompt again">
                  <RotateCcw className="size-4" />
                </button>
              )}
              <span className="ml-auto text-[12.5px] text-[var(--faint)]">{m.model}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
})

function VoiceClip({ asset, label }: { asset: AssetRef; label: string }) {
  return <AudioPlayer src={asset.url} durationMs={asset.durationMs} label={label} />
}

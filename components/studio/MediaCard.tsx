"use client"

import { memo, useEffect, useState } from "react"
import { Download, RotateCcw, Scissors, X } from "lucide-react"
import { editorHref } from "@/lib/editor"
import type { AssetRef } from "@/lib/board"
import { usePresence } from "@/lib/motion"
import { downloadAsset, useAssetUrl } from "@/lib/media"
import { AudioPlayer } from "@/components/ui/AudioPlayer"
import { BoardPicker } from "@/components/ui/BoardPicker"

export interface CardAsset extends AssetRef {
  prompt?: string
}

const ACTION = "icon-btn !bg-black/65 !text-white hover:!bg-black/85"

/** One result in a studio, a chat or the Library: the media, and its actions (on hover or focus; always on touch screens). */
export const MediaCard = memo(function MediaCard({ asset, onOpen, onReuse, bare, develop, fill }: { asset: CardAsset; onOpen?: () => void; onReuse?: (prompt: string) => void; /** the media alone; its actions are elsewhere */ bare?: boolean; /** arrives like a print developing */ develop?: boolean; /** takes its parent's size */ fill?: boolean }) {
  const url = useAssetUrl(asset)
  const [loaded, setLoaded] = useState(false)
  const ratio = asset.width && asset.height ? `${asset.width} / ${asset.height}` : asset.kind === "video" ? "16 / 9" : "1 / 1"
  const actions = (
    <>
      {asset.prompt && onReuse && (
        <button className={ACTION} title="Use this prompt" aria-label="Use this prompt" onClick={() => onReuse(asset.prompt!)}>
          <RotateCcw className="size-4" />
        </button>
      )}
      {!asset.url.startsWith("idb:") && (
        <a className={ACTION} title="Open in Editor" aria-label="Open in Editor" href={editorHref(asset)}>
          <Scissors className="size-4" />
        </a>
      )}
      <button className={ACTION} title="Download" aria-label="Download" onClick={() => downloadAsset(asset)}>
        <Download className="size-4" />
      </button>
      <BoardPicker items={() => [{ asset, prompt: asset.prompt }]} label="" className={ACTION} align="right" />
    </>
  )
  if (asset.kind === "audio")
    return (
      <figure data-kind="audio" className="rounded-2xl bg-paper-2 p-3">
        {url && <AudioPlayer src={url} durationMs={asset.durationMs} label={asset.prompt ?? asset.name} />}
        <figcaption className="mt-2 flex items-end gap-1.5">
          <span className="line-clamp-2 min-w-0 flex-1 px-1 text-[13.5px] leading-5 text-ink/90">{asset.prompt ?? asset.name}</span>
          {actions}
        </figcaption>
      </figure>
    )
  return (
    <figure data-kind={asset.kind} className={`group relative overflow-hidden rounded-2xl bg-paper-3 ${fill ? "h-full w-full" : ""}`} style={fill ? undefined : { aspectRatio: ratio }}>
      {url &&
        (asset.kind === "image" ? (
          <button type="button" onClick={onOpen} disabled={!onOpen} className="absolute inset-0 focus-visible:-outline-offset-4" aria-label={`View ${asset.prompt ?? asset.name ?? "image"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" decoding="async" ref={(el) => {
              if (el?.complete) setLoaded(true)
            }} onLoad={() => setLoaded(true)} data-loaded={loaded || undefined} className={`h-full w-full object-cover ${develop ? "develop" : "arrive"}`} />
          </button>
        ) : (
          <video src={url} controls preload="metadata" playsInline aria-label={asset.prompt ?? asset.name} className={`absolute inset-0 h-full w-full bg-black object-contain ${develop ? "develop" : ""}`} />
        ))}
      {!bare && <figcaption className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">{actions}</figcaption>}
    </figure>
  )
})

export function Lightbox({ asset, onClose }: { asset: CardAsset | null; onClose: () => void }) {
  const { shown, leaving } = usePresence(asset)
  const url = useAssetUrl(shown ?? undefined)
  useEffect(() => {
    if (!asset) return
    const back = document.activeElement as HTMLElement | null
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("keydown", esc)
      back?.focus()
    }
  }, [asset, onClose])
  if (!shown) return null
  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-black/90 p-4 sm:p-8" onClick={onClose} role="dialog" aria-modal="true" aria-label="Image">
      <button autoFocus className={`${ACTION} !fixed right-4 top-4 !size-10`} aria-label="Close" onClick={onClose}>
        <X className="size-5" />
      </button>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={shown.prompt ?? ""} className="sheet min-h-0 max-w-full rounded-2xl object-contain" />
      )}
      {shown.prompt && <p className="max-w-2xl shrink-0 text-center text-[14px] leading-6 text-white/90">{shown.prompt}</p>}
    </div>
  )
}

"use client"

import { memo, useState } from "react"
import { Download, Maximize2, Pencil, RotateCcw, Scissors } from "lucide-react"
import { editorHref } from "@/lib/editor"
import type { AssetRef } from "@/lib/board"
import { downloadAsset, useAssetUrl } from "@/lib/media"
import { AudioPlayer } from "@/components/ui/AudioPlayer"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { Player } from "@/components/ui/Player"

export interface CardAsset extends AssetRef {
  prompt?: string
}

const ACTION = "icon-btn !bg-black/65 !text-white hover:!bg-black/85"

/** One result in a studio, a chat or the Library: the media, and its actions (on hover or focus; always on touch screens). */
export const MediaCard = memo(function MediaCard({ asset, onOpen, onReuse, onEdit, bare, develop, fill }: { asset: CardAsset; onOpen?: () => void; onReuse?: (prompt: string) => void; /** opens a picture to change it */ onEdit?: () => void; /** the media alone; its actions are elsewhere */ bare?: boolean; /** arrives like a print developing */ develop?: boolean; /** takes its parent's size */ fill?: boolean }) {
  const url = useAssetUrl(asset)
  const [loaded, setLoaded] = useState(false)
  /** a clip's own shape, when it wasn't kept with it */
  const [seen, setSeen] = useState<string>()
  const ratio = asset.width && asset.height ? `${asset.width} / ${asset.height}` : asset.kind === "video" ? (seen ?? "16 / 9") : "1 / 1"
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
          <Player src={url} label={asset.prompt ?? asset.name} onSize={(w, h) => w && h && setSeen(`${w} / ${h}`)} className={`!absolute inset-0 ${develop ? "develop" : ""}`} />
        ))}
      {bare && asset.kind === "video" && onOpen && (
        <button type="button" className={`${ACTION} !absolute right-2 top-2`} title="Open" aria-label="Open" onClick={onOpen}>
          <Maximize2 className="size-4" />
        </button>
      )}
      {onEdit && asset.kind === "image" && (
        <button type="button" onClick={onEdit} className="absolute bottom-2.5 left-2.5 flex h-9 items-center gap-1.5 rounded-full bg-black/70 px-3.5 text-[13.5px] font-medium text-white transition-colors hover:bg-black/90">
          <Pencil className="size-3.5" /> Edit
        </button>
      )}
      {!bare && <figcaption className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">{actions}</figcaption>}
    </figure>
  )
})

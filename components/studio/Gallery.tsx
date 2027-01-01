"use client"

/** Files in rows of one height, each as wide as its own shape, in order. */
import { memo, useRef, useState } from "react"
import { Check, Download, Heart, Play, RotateCcw } from "lucide-react"
import { downloadAsset, fmtDuration, useAssetUrl } from "@/lib/media"
import { keepPoster } from "@/lib/posters"
import { soft } from "@/lib/picture-sources"
import type { LibraryAsset } from "@/lib/store"
import { plain } from "@/lib/places"
import { AudioPlayer } from "@/components/ui/AudioPlayer"

const ACTION = "icon-btn !size-9 !bg-black/65 !text-white hover:!bg-black/85"
/** A frame's share of its row. Very wide or tall ones are cropped, so a row keeps its height. */
export const share = (ratio: number): React.CSSProperties => {
  const r = Math.min(2.6, Math.max(0.5, ratio))
  return { flexGrow: r, flexBasis: `calc(var(--row) * ${r})`, aspectRatio: String(r), maxWidth: `calc(var(--row) * ${r} * var(--most))` }
}

export const Rows = ({ children, className = "", ...rest }: React.ComponentProps<"div">) => (
  <div {...rest} className={`flex flex-wrap gap-2 [--most:2.8] [--row:128px] sm:gap-3 sm:[--most:1.7] sm:[--row:210px] ${className}`}>
    {children}
    {/* takes what is left of the last row */}
    <span aria-hidden className="h-0 min-w-0 grow-[999] basis-0" />
  </div>
)

interface TileProps {
  asset: LibraryAsset
  /** near the top of its page: loads before the rest */
  first?: boolean
  develop?: boolean
  onOpen: (a: LibraryAsset) => void
  onReuse?: (a: LibraryAsset) => void
  onFavourite?: (a: LibraryAsset) => void
  /** given = it can be selected */
  onSelect?: (a: LibraryAsset, range: boolean) => void
  selected?: boolean
  /** something is selected, so a press selects */
  selecting?: boolean
  onDrag?: (a: LibraryAsset, e: React.DragEvent) => void
}

export const Tile = memo(function Tile({ asset, first, develop, onOpen, onReuse, onFavourite, onSelect, selected, selecting, onDrag }: TileProps) {
  const full = useAssetUrl(asset)
  const url = asset.thumb ?? full
  const [loaded, setLoaded] = useState(false)
  /** a clip with a picture of its own loads once it is pointed at */
  const [awake, setAwake] = useState(false)
  const [seen, setSeen] = useState<number>()
  const clip = useRef<HTMLVideoElement>(null)
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = useRef(false)
  const name = plain(asset.prompt) || asset.name || asset.kind
  const ratio = asset.width && asset.height ? asset.width / asset.height : (seen ?? (asset.kind === "image" ? 1 : 16 / 9))
  const press = (e: React.MouseEvent) => {
    if (held.current) return void (held.current = false)
    if (onSelect && (selecting || e.ctrlKey || e.metaKey || e.shiftKey)) onSelect(asset, e.shiftKey)
    else onOpen(asset)
  }
  const letGo = () => clearTimeout(hold.current)

  return (
    <figure
      data-kind={asset.kind}
      data-selected={selected || undefined}
      draggable={Boolean(onDrag)}
      onDragStart={(e) => onDrag?.(asset, e)}
      onPointerEnter={(e) => {
        if (e.pointerType === "touch") return
        setAwake(true)
        clip.current?.play().catch(() => undefined)
      }}
      onPointerLeave={() => {
        letGo()
        setAwake(false)
        if (clip.current) {
          clip.current.pause()
          clip.current.currentTime = 0
        }
      }}
      className="group relative overflow-hidden rounded-2xl bg-paper-3 [content-visibility:auto]"
      style={{ ...share(asset.kind === "audio" ? 1.7 : ratio), ...(asset.tool === "cutout" ? undefined : soft(asset)) }}
    >
      {asset.kind === "audio" ? (
        <div className="flex h-full flex-col justify-end gap-2 p-3" onClick={selecting ? press : undefined}>
          <figcaption className="line-clamp-4 min-h-0 flex-1 px-1 pt-8 text-[13.5px] leading-5 text-ink/90 sm:line-clamp-5">{name}</figcaption>
          <div className={selecting ? "pointer-events-none" : ""}>{full && <AudioPlayer src={full} durationMs={asset.durationMs} label={name} />}</div>
        </div>
      ) : (
        <button
          type="button"
          onClick={press}
          onPointerDown={(e) => {
            if (!onSelect || e.pointerType !== "touch") return
            held.current = false
            hold.current = setTimeout(() => {
              held.current = true
              navigator.vibrate?.(12)
              onSelect(asset, false)
            }, 420)
          }}
          onPointerUp={letGo}
          onPointerMove={(e) => (Math.abs(e.movementX) + Math.abs(e.movementY) > 6 ? letGo() : undefined)}
          onPointerCancel={letGo}
          onContextMenu={(e) => held.current && e.preventDefault()}
          aria-label={selecting ? `${selected ? "Deselect" : "Select"} ${name}` : `Open ${name}`}
          aria-pressed={selecting ? Boolean(selected) : undefined}
          className={`absolute inset-0 select-none transition-transform duration-200 focus-visible:-outline-offset-4 ${selected ? "scale-[0.92] overflow-hidden rounded-xl" : ""}`}
        >
          {url &&
            (asset.kind === "image" || asset.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt=""
                loading={first ? "eager" : "lazy"}
                fetchPriority={first ? "high" : undefined}
                decoding="async"
                draggable={false}
                ref={(el) => {
                  if (el?.complete && el.naturalWidth) setLoaded(true)
                }}
                onLoad={(e) => {
                  setLoaded(true)
                  if (!asset.width) setSeen(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)
                }}
                data-loaded={loaded || undefined}
                className={`h-full w-full object-cover ${develop ? "develop" : "arrive"}`}
              />
            ) : (
              <video ref={clip} src={`${full}#t=0.05`} crossOrigin="anonymous" muted loop playsInline preload="metadata" onLoadedData={(e) => keepPoster(asset, e.currentTarget)} onLoadedMetadata={(e) => !asset.width && setSeen(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 16 / 9)} className={`h-full w-full object-cover ${develop ? "develop" : ""}`} />
            ))}
          {asset.kind === "video" && asset.thumb && awake && full && <video ref={clip} src={full} muted loop playsInline autoPlay className="absolute inset-0 h-full w-full object-cover" />}
        </button>
      )}
      {asset.kind === "video" && (
        <span aria-hidden className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[11.5px] font-medium text-white">
          <Play className="size-3 fill-current" /> {fmtDuration(asset.durationMs)}
        </span>
      )}
      {onSelect && (
        <button
          type="button"
          onClick={(e) => onSelect(asset, e.shiftKey)}
          aria-label={`${selected ? "Deselect" : "Select"} ${name}`}
          aria-pressed={Boolean(selected)}
          className={`absolute left-1 top-1 grid size-10 place-items-center transition-opacity focus-visible:opacity-100 ${selecting ? "" : "opacity-0 group-hover:opacity-100 pointer-coarse:hidden"}`}
        >
          <span className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${selected ? "border-blue bg-blue text-on" : "border-white/90 bg-black/45"}`}>{selected && <Check className="size-3.5" strokeWidth={3} />}</span>
        </button>
      )}
      {!selecting && (
        <div className="absolute right-2 top-2 flex gap-1.5">
          <div className="flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden">
            {asset.prompt && onReuse && (
              <button type="button" className={ACTION} title="Use this prompt" aria-label="Use this prompt" onClick={() => onReuse(asset)}>
                <RotateCcw className="size-4" />
              </button>
            )}
            <button type="button" className={ACTION} title="Download" aria-label="Download" onClick={() => downloadAsset(asset)}>
              <Download className="size-4" />
            </button>
          </div>
          {onFavourite && (
            <button type="button" className={`${ACTION} ${asset.favourite ? "" : "opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:hidden"}`} title="Favourite" aria-label="Favourite" aria-pressed={Boolean(asset.favourite)} onClick={() => onFavourite(asset)}>
              <Heart className={`size-4 ${asset.favourite ? "fill-act text-act" : ""}`} />
            </button>
          )}
        </div>
      )}
    </figure>
  )
})

/** Frames in the shape of what's coming, while a list loads for the first time. */
export const Waiting = () => (
  <Rows role="status" aria-label="Loading">
    {[1, 0.75, 1.78, 1.33, 1, 1.78, 0.8, 1.5].map((r, i) => (
      <div key={i} className="skeleton rounded-2xl" style={share(r)} />
    ))}
  </Rows>
)

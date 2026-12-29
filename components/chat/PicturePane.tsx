"use client"

/** A picture of this chat, large beside it, with the tools that change it. Each change is a new version. */
import { useEffect, useState } from "react"
import { Brush, ChevronLeft, ChevronRight, Columns2, Download, Ellipsis, Eraser, Link2, Loader2, MessageCircle, Palette, Pencil, Scaling, SlidersHorizontal, Sparkles, SquareDashedMousePointer } from "lucide-react"
import { creditLabel, useApp } from "@/lib/app-state"
import { downloadAsset } from "@/lib/media"
import { plain } from "@/lib/places"
import { copyLink, toCanva } from "@/lib/share"
import { store, type EditRequest, type LibraryAsset } from "@/lib/store"
import { useViewer } from "@/lib/viewer"
import { useWorking, work } from "@/lib/working"
import { Close } from "@/components/ui/Close"
import { Compare } from "@/components/studio/tools/Compare"
import { useFit } from "@/components/studio/tools/stage"
import { NAMES, own, saidOf, ToolPanel, type Tool } from "@/components/studio/tools/Tools"
import { PILL, TOOLBAR } from "./PanelBar"

interface Props {
  asset: LibraryAsset
  /** its versions, oldest first */
  trail: LibraryAsset[]
  onShow: (a: LibraryAsset) => void
  onMade: (what: string, a: LibraryAsset) => void
}

export function PicturePane({ asset, trail, onShow, onMade }: Props) {
  const prices = useApp((s) => s.models?.tools)
  const busy = useWorking((w) => w.list.some((x) => x.from === asset.id && !x.error))
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const [tool, setTool] = useState<Tool | null>(null)
  const [comparing, setComparing] = useState(false)
  const [size, setSize] = useState({ w: asset.width ?? 0, h: asset.height ?? 0 })
  const ratio = size.w && size.h ? size.w / size.h : 1
  const box = useFit(area, ratio)
  const scale = size.w && box.w > size.w * 2 ? (size.w * 2) / box.w : 1
  const at = trail.findIndex((a) => a.id === asset.id)
  const parent = trail.find((a) => a.id === asset.from)
  const comparable = parent?.width && parent.height && Math.abs(parent.width / parent.height / ratio - 1) < 0.02 ? parent : undefined
  const name = asset.name || plain(asset.prompt) || "Picture"

  // Escape leaves the tool first, then the panel
  useEffect(() => {
    if (!tool) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as Element).tagName === "TEXTAREA") return
      e.stopPropagation()
      setTool(null)
    }
    document.addEventListener("keydown", esc, true)
    return () => document.removeEventListener("keydown", esc, true)
  }, [tool])

  const edit = async (req: Omit<EditRequest, "image">) => {
    setTool(null)
    setComparing(false)
    const what = saidOf(req)
    const made = await work({
      kind: "image",
      prompt: what,
      ratio,
      count: 1,
      from: asset.id,
      run: async () => {
        const r = await store.editImage({ ...req, image: asset.id })
        return { assets: [r.asset], credits: r.credits }
      },
    })
    if (made?.[0]) onMade(what, { ...made[0], from: asset.id })
  }
  const pick = (t: Tool) => () => {
    setComparing(false)
    setTool(t)
  }

  return (
    <div className="@container/pic flex min-h-0 flex-1 flex-col">
      <div className={TOOLBAR}>
        {tool ? (
          <>
            <Close small label="Back" onClick={() => setTool(null)} />
            <p className="pl-1.5 text-[14px] font-medium">{NAMES[tool]}</p>
          </>
        ) : (
          <>
            {trail.length > 1 && (
              <div role="group" aria-label="Versions" className="flex shrink-0 items-center">
                <button type="button" className="icon-btn" disabled={at < 1} onClick={() => onShow(trail[at - 1])} aria-label="Earlier version" title="Earlier version"><ChevronLeft className="size-4" /></button>
                <span className="min-w-8 text-center text-[13px] tabular-nums">{at + 1}/{trail.length}</span>
                <button type="button" className="icon-btn" disabled={at < 0 || at === trail.length - 1} onClick={() => onShow(trail[at + 1])} aria-label="Later version" title="Later version"><ChevronRight className="size-4" /></button>
              </div>
            )}
            <div className={`${PILL} justify-center gap-2 px-3 @max-xs:invisible`}>
              <span className="truncate" title={name}>{name}</span>
              {size.w > 0 && <span className="shrink-0 text-[var(--faint)] @max-lg:hidden">{size.w} × {size.h}</span>}
            </div>
            {comparable && <Tap icon={Columns2} label="Compare" on={comparing} onClick={() => setComparing((c) => !c)} />}
            <Tap icon={Palette} label="Open in Canva" onClick={() => toCanva(asset)} />
            <Tap icon={Link2} label="Copy link" onClick={() => copyLink(asset)} />
            <Tap icon={Download} label="Download" onClick={() => downloadAsset(asset)} />
            <Tap icon={Ellipsis} label="More" onClick={() => useViewer.getState().open(asset, trail)} />
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col @2xl/pic:flex-row">
        <div className="relative m-4 min-h-0 min-w-0 flex-1">
          <div ref={setArea} className="absolute inset-0 grid place-items-center">
            {!own(tool) && (
              <div ref={setFrame} className="relative rounded-xl" style={{ width: box.w * scale, height: box.h * scale }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.url}
                  alt={name}
                  draggable={false}
                  decoding="async"
                  onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  style={asset.tool === "cutout" ? { background: "repeating-conic-gradient(#2a2a31 0 25%, #1d1d23 0 50%) 0 0 / 24px 24px" } : asset.thumb ? { backgroundImage: `url("${asset.thumb}")` } : undefined}
                  className="h-full w-full rounded-[inherit] bg-paper-3 bg-cover"
                />
                {comparing && comparable && <Compare before={comparable.url} />}
                {busy && (
                  <div role="status" className="generating absolute inset-0 grid place-items-center rounded-[inherit] !bg-black/55">
                    <span className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-[14px] font-medium text-white">
                      <Loader2 className="size-4 animate-spin" /> Working
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {tool && size.w > 0 && (
          <div className="fade max-h-[46%] shrink-0 overflow-y-auto border-t border-[var(--line)] p-4 scroll-thin @2xl/pic:max-h-none @2xl/pic:w-[300px] @2xl/pic:border-l @2xl/pic:border-t-0">
            <ToolPanel tool={tool} asset={asset} url={asset.url} width={size.w} height={size.h} frame={frame} area={area} prices={prices} onGo={edit} onKept={(made, what) => (setTool(null), onMade(what, made))} />
          </div>
        )}
      </div>
      {!tool && (
        <div role="toolbar" aria-label="Edit the picture" className="mx-auto mb-4 flex max-w-[calc(100%-24px)] shrink-0 flex-wrap justify-center gap-0.5 rounded-2xl border border-[var(--line)] bg-paper-3 p-1.5">
          <Big icon={Pencil} label="Mark up" cost={prices?.mark} disabled={busy} onClick={pick("mark")} />
          {prices?.mark !== undefined && <Big icon={MessageCircle} label="Comment" cost={prices.mark} disabled={busy} onClick={pick("comment")} />}
          {prices && (
            <>
              <Big icon={SquareDashedMousePointer} label="Remove BG" cost={prices.cutout} disabled={busy} onClick={() => edit({ tool: "cutout" })} />
              <Big icon={Eraser} label="Erase" cost={prices.erase} disabled={busy} onClick={pick("erase")} />
              <Big icon={Brush} label="Replace" cost={prices.fill} disabled={busy} onClick={pick("paint")} />
            </>
          )}
          <Big icon={Scaling} label="Resize" disabled={busy} onClick={pick("resize")} />
          <Big icon={SlidersHorizontal} label="Adjust" disabled={busy} onClick={pick("adjust")} />
          {prices && Math.max(size.w, size.h) < 4096 && <Big icon={Sparkles} label="Enlarge" cost={prices.upscale} disabled={busy} onClick={() => edit({ tool: "upscale" })} />}
        </div>
      )}
    </div>
  )
}

function Tap({ icon: Icon, label, on, onClick }: { icon: typeof Brush; label: string; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`icon-btn shrink-0 ${on ? "!bg-blue !text-black" : ""}`} aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <Icon className="size-4" />
    </button>
  )
}

function Big({ icon: Icon, label, cost, disabled, onClick }: { icon: typeof Brush; label: string; cost?: number; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} title={cost === undefined ? label : `${label}, ${creditLabel(cost)}`} className="flex h-13 min-w-[66px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 text-[12px] text-ink/85 transition-[background-color,color,transform] enabled:hover:bg-ink/[0.1] enabled:hover:text-ink enabled:active:scale-95 disabled:opacity-45">
      <Icon className="size-[18px]" aria-hidden />
      {label}
    </button>
  )
}

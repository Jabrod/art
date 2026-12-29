"use client"

/** A file, full screen, with everything that can be done to it. An edit makes a new file; the old one stays. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowUp, Brush, Eraser, MessageCircle, Pencil, Scaling, ChevronLeft, ChevronRight, Clapperboard, Columns2, Copy, Download, Expand as ExpandIcon, Film, Folder, Heart, ImageIcon, Images, Link2, Loader2, Palette, Scissors, SlidersHorizontal, Sparkles, SquareDashedMousePointer, Trash2 } from "lucide-react"
import { creditLabel, useApp } from "@/lib/app-state"
import { editorHref } from "@/lib/editor"
import { change, uploadAll } from "@/lib/library"
import { modelFor, pickImage, useMaker, videoLocked } from "@/lib/maker"
import { addAssets, addFiles, useMaterials } from "@/lib/materials"
import { downloadAsset, useAssetUrl } from "@/lib/media"
import { usePresence } from "@/lib/motion"
import { frameOf } from "@/lib/picture"
import { copyImage, copyLink, toCanva } from "@/lib/share"
import { store, type EditRequest, type LibraryAsset } from "@/lib/store"
import { plain } from "@/lib/places"
import { useViewer } from "@/lib/viewer"
import { complain, useWorking, work } from "@/lib/working"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { Close } from "@/components/ui/Close"
import { ModelPicker } from "@/components/ui/ModelPicker"
import { Player } from "@/components/ui/Player"
import { FolderMenu } from "./FolderMenu"
import { Compare } from "./tools/Compare"
import { useFit, Words } from "./tools/stage"
import { NAMES, own, saidOf, ToolPanel, type Tool } from "./tools/Tools"

const PANEL = "row flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] text-ink/90 transition-colors hover:bg-ink/[0.08] hover:text-ink disabled:opacity-45"

export function Viewer() {
  const { asset, list, trail, show, close } = useViewer()
  const { shown, leaving } = usePresence(asset)
  const box = useRef<HTMLDivElement>(null)
  const open = Boolean(asset)

  // Back closes it, as it would a page
  const pushed = useRef(false)
  useEffect(() => {
    if (!open) return
    const back = document.activeElement as HTMLElement | null
    window.history.pushState(null, "", window.location.href)
    pushed.current = true
    const gone = () => {
      pushed.current = false
      close()
    }
    window.addEventListener("popstate", gone)
    setTimeout(() => box.current?.focus({ preventScroll: true }), 30)
    return () => {
      window.removeEventListener("popstate", gone)
      if (pushed.current) window.history.back()
      pushed.current = false
      back?.focus?.({ preventScroll: true })
    }
  }, [open, close])

  if (!shown) return null
  const at = list.findIndex((a) => a.id === shown.id)
  const next = at < 0 ? undefined : list[at + 1]
  const before = at > 0 ? list[at - 1] : undefined
  return (
    <div ref={box} tabIndex={-1} data-leaving={leaving} role="dialog" aria-modal="true" aria-label={plain(shown.prompt) || shown.name || shown.kind} className="fade fixed inset-0 z-[80] flex flex-col bg-[#0a0a0c] outline-none md:flex-row">
      <Open key={shown.id} asset={shown} trail={trail} show={show} close={close} next={next} before={before} root={box} leave={() => { pushed.current = false; close() }} />
      {next?.kind === "image" && <link rel="prefetch" as="image" href={next.url} />}
    </div>
  )
}

function Open({ asset, trail, show, close, leave, next, before, root }: { asset: LibraryAsset; trail: LibraryAsset[]; show: (a: LibraryAsset) => void; close: () => void; /** closes on the way to another page */ leave: () => void; next?: LibraryAsset; before?: LibraryAsset; root: React.RefObject<HTMLDivElement | null> }) {
  const router = useRouter()
  const url = useAssetUrl(asset)
  const models = useApp((s) => s.models)
  const credits = useApp((s) => s.me?.credits)
  const { toast } = useApp.getState()
  const { s, set } = useMaker()
  const busy = useWorking((w) => w.list.find((x) => x.from === asset.id && !x.error))
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const [tool, setTool] = useState<Tool | null>(null)
  const [comparing, setComparing] = useState(false)
  const [size, setSize] = useState({ w: asset.width ?? 0, h: asset.height ?? 0 })
  const [words, setWords] = useState("")
  const [name, setName] = useState(asset.name ?? "")
  const [grabbing, setGrabbing] = useState(false)
  const clip = useRef<HTMLVideoElement>(null)

  const picture = asset.kind === "image"
  const local = asset.url.startsWith("idb:")
  const managed = Boolean(models?.features?.includes("library")) && !local
  const prices = local ? undefined : models?.tools
  const ratio = size.w && size.h ? size.w / size.h : picture ? 1 : 16 / 9
  const box = useFit(area, ratio)
  // small pictures aren't blown up past twice their size
  const scale = picture && size.w && box.w > size.w * 2 ? (size.w * 2) / box.w : 1
  const text = plain(asset.prompt)
  const parent = asset.from ? trail.find((a) => a.id === asset.from) : undefined
  const comparable = parent && parent.kind === "image" && parent.width && parent.height && Math.abs(parent.width / parent.height / ratio - 1) < 0.02 ? parent : undefined

  // the models that can work from an image, and the one this change would use
  const able = useMemo(() => (models ? { ...models, image: models.image.filter((m) => m.refs) } : null), [models])
  const editor = pickImage(able, { ...s, imageModel: modelFor(able?.image, s.imageModel, () => true) }, 1)
  const again = models?.image.find((m) => m.id === asset.model)
  const label = again?.label ?? models?.video.find((m) => m.id === asset.model)?.label

  const step = useCallback((to?: LibraryAsset) => to && !tool && show(to), [tool, show])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /TEXTAREA|INPUT|SELECT/.test((e.target as Element).tagName)
      if (e.key === "Escape") {
        e.preventDefault()
        if (tool) setTool(null)
        else if (comparing) setComparing(false)
        else close()
      } else if (e.key === "ArrowRight" && !typing) step(next)
      else if (e.key === "ArrowLeft" && !typing) step(before)
      else if (e.key === "Tab" && root.current) {
        const all = [...root.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not([hidden]), textarea, video")].filter((x) => x.offsetParent)
        const end = e.shiftKey ? all[0] : all[all.length - 1]
        if (document.activeElement !== end) return
        e.preventDefault()
        ;(e.shiftKey ? all[all.length - 1] : all[0])?.focus()
      }
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [tool, comparing, close, step, next, before, root])

  /** Starts an edit; its result takes this one's place on screen when it's ready. */
  const start = async (prompt: string, run: Parameters<typeof work>[0]["run"], at = ratio, count = 1) => {
    setTool(null)
    setComparing(false)
    const made = await work({ kind: "image", prompt, ratio: at, count, from: asset.id, run })
    if (!made) return
    const seen = made.map((a) => useViewer.getState().grew(asset.id, a))
    if (!seen[0]) toast("Your edit is ready.", "ok")
  }
  const edit = (req: Omit<EditRequest, "image">) =>
    start(saidOf(req), async () => {
      const r = await store.editImage({ ...req, image: asset.id })
      return { assets: [r.asset], credits: r.credits }
    })
  const describe = () => {
    const prompt = words.trim()
    if (!prompt || !editor || busy) return
    setWords("")
    start(prompt, () => store.generateImage({ prompt, model: editor.model.id, quality: editor.quality, from: [asset.id], count: 1 }))
  }
  const versions = () => {
    if (!editor) return
    start(text, () => store.generateImage({ prompt: text || "Make a new version of this image: the same subject and style, seen a little differently.", model: editor.model.id, quality: editor.quality, from: [asset.id], count: 2 }), ratio, 2)
  }

  const go = (path: string) => {
    leave()
    router.replace(path)
  }
  const animate = () => {
    addAssets("start", [asset])
    go(text ? `/video?prompt=${encodeURIComponent(text)}` : "/video")
  }
  /** a frame of this clip: kept as an image, or where the next clip starts */
  const grab = async (what: "keep" | "go on") => {
    setGrabbing(true)
    try {
      const file = await frameOf(asset.url, what === "keep" ? (clip.current?.currentTime ?? 0) : "last")
      if (what === "keep") {
        const [kept] = await uploadAll([new File([file], `${(asset.name ?? "clip").replace(/\.\w+$/, "")}-frame.jpg`, { type: file.type })])
        if (kept) toast("Frame saved to your Library.", "ok")
      } else {
        useMaterials.setState({ end: [] })
        void addFiles("start", [file])
        go("/video")
      }
    } catch (e) {
      complain(e)
    } finally {
      setGrabbing(false)
    }
  }
  const rename = () => {
    const to = name.trim()
    if (!to) return setName(asset.name ?? "")
    if (to !== asset.name) change([asset], { name: to })
  }
  const bin = () => {
    change([asset], { deleted: true }).then((ok) => ok && toast("Moved to the bin.", "ok"))
    if (next ?? before) show((next ?? before)!)
    else close()
  }
  // a change made here shows here
  const mark = (what: Parameters<typeof change>[1]) => {
    change([asset], what)
    useViewer.setState((v) => ({
      asset: v.asset && { ...v.asset, ...("folder" in what ? { folder: what.folder ?? undefined } : { favourite: what.favourite }) },
      list: v.list.map((a) => (a.id === asset.id ? { ...a, ...("folder" in what ? { folder: what.folder ?? undefined } : { favourite: what.favourite }) } : a)),
    }))
  }

  return (
    <>
      <div className="relative flex min-h-[38dvh] min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-1 px-3">
          <Close autoFocus={false} onClick={() => (tool ? setTool(null) : close())} label={tool ? "Back" : "Close"} />
          {tool && <p className="pl-2 text-[15px] font-medium">{NAMES[tool]}</p>}
          <span className="ml-auto" />
          {!tool && comparable && (
            <button type="button" className={`chip ${comparing ? "chip-active" : ""}`} aria-pressed={comparing} onClick={() => setComparing((c) => !c)}>
              <Columns2 className="size-3.5" /> Compare
            </button>
          )}
          {!tool && managed && (
            <button type="button" className="icon-btn !size-10" aria-pressed={Boolean(asset.favourite)} aria-label="Favourite" title="Favourite" onClick={() => mark({ favourite: !asset.favourite })}>
              <Heart className={`size-[18px] transition-transform ${asset.favourite ? "scale-110 fill-act text-act" : ""}`} />
            </button>
          )}
          {!tool && (
            <button type="button" className="icon-btn !size-10" aria-label="Download" title="Download" onClick={() => downloadAsset(asset)}>
              <Download className="size-[18px]" />
            </button>
          )}
        </div>
        <div className="relative mx-3 mb-3 min-h-0 flex-1 sm:mx-14">
          <div ref={setArea} className="absolute inset-0 grid place-items-center">
            {!own(tool) && url && (
              <div ref={setFrame} className="sheet relative rounded-xl" style={{ width: box.w * scale, height: box.h * scale }}>
                {picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={text || asset.name || ""}
                    draggable={false}
                    decoding="async"
                    onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                    style={asset.tool === "cutout" ? { background: "repeating-conic-gradient(#2a2a31 0 25%, #1d1d23 0 50%) 0 0 / 24px 24px" } : asset.thumb ? { backgroundImage: `url("${asset.thumb}")` } : undefined}
                    className="h-full w-full rounded-[inherit] bg-cover"
                  />
                ) : (
                  <Player key={url} ref={clip} src={url} auto label={text || asset.name} onSize={(w, h) => setSize({ w, h })} className="h-full w-full rounded-[inherit]" />
                )}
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
          {!tool && (
            <>
              <button type="button" disabled={!before} onClick={() => step(before)} aria-label="Previous" className="icon-btn !absolute -left-12 top-1/2 !size-10 -translate-y-1/2 disabled:invisible max-sm:left-0 max-sm:bg-black/55">
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" disabled={!next} onClick={() => step(next)} aria-label="Next" className="icon-btn !absolute -right-12 top-1/2 !size-10 -translate-y-1/2 disabled:invisible max-sm:right-0 max-sm:bg-black/55">
                <ChevronRight className="size-5" />
              </button>
            </>
          )}
        </div>
        {!tool && trail.length > 1 && (
          <div role="group" aria-label="Versions" className="mx-auto mb-3 flex max-w-full shrink-0 gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none]">
            {trail.map((a, i) => (
              <button key={a.id} type="button" onClick={() => show(a)} aria-label={`Version ${i + 1}`} aria-current={a.id === asset.id || undefined} className="size-13 shrink-0 overflow-hidden rounded-lg opacity-60 outline-blue transition-opacity hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:outline-2 aria-[current=true]:outline-offset-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.thumb ?? a.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <aside key={tool ?? "menu"} className="flex max-h-[56dvh] w-full shrink-0 flex-col overflow-y-auto border-[var(--line)] bg-paper-2 p-4 pb-[max(16px,env(safe-area-inset-bottom))] scroll-thin max-md:rounded-t-3xl max-md:border-t md:max-h-none md:w-[340px] md:border-l">
        {tool && url && (
          <ToolPanel
            tool={tool}
            asset={asset}
            url={url}
            width={size.w || 1}
            height={size.h || 1}
            frame={frame}
            area={area}
            prices={prices}
            onGo={edit}
            onKept={(made) => {
              setTool(null)
              useViewer.getState().grew(asset.id, made)
            }}
          />
        )}
        {!tool && (
          <div className="fade">
            {managed ? (
              <input value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} maxLength={120} aria-label="Name" className="-mx-2 w-[calc(100%+16px)] truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[15px] font-medium transition-colors hover:border-[var(--line)] focus:border-blue max-sm:text-[16px]" />
            ) : (
              <p className="truncate py-1 text-[15px] font-medium">{asset.name}</p>
            )}
            <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">{[label, size.w ? `${size.w} × ${size.h}` : ""].filter(Boolean).join(", ")}</p>
            {text && <p className="mt-3 max-h-24 overflow-y-auto whitespace-pre-wrap text-[13.5px] leading-6 text-ink/80 scroll-thin">{text}</p>}

            {picture && !local && prices && editor && (
              <div className="mt-4">
                <Words value={words} onChange={setWords} placeholder="Describe a change" rows={2} onEnter={describe} />
                <div className="mt-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <ModelPicker kind="image" models={able} value={editor.model.id} onChange={(imageModel) => set({ imageModel })} />
                  </div>
                  <span className="shrink-0 text-[12.5px] text-[var(--muted)]">{creditLabel(editor.credits)}</span>
                  <button type="button" disabled={!words.trim() || Boolean(busy)} onClick={describe} aria-label="Change it" title="Change it" className="grid size-10 shrink-0 place-items-center rounded-full bg-act text-on transition-[background-color,transform] enabled:hover:bg-act-hi enabled:active:scale-90 disabled:bg-act/20 disabled:text-act">
                    <ArrowUp className="size-[18px]" />
                  </button>
                </div>
              </div>
            )}

            <div className="-mx-1 mt-4 border-t border-[var(--line)] pt-3">
              {picture && prices && (
                <>
                  {prices.mark !== undefined && (
                    <>
                      <Row icon={Pencil} label="Mark up" cost={prices.mark} disabled={busy} onClick={() => setTool("mark")} />
                      <Row icon={MessageCircle} label="Comment" cost={prices.mark} disabled={busy} onClick={() => setTool("comment")} />
                    </>
                  )}
                  <Row icon={Brush} label="Replace a part" cost={prices.fill} disabled={busy} onClick={() => setTool("paint")} />
                  <Row icon={Eraser} label="Erase" cost={prices.erase} disabled={busy} onClick={() => setTool("erase")} />
                  <Row icon={ExpandIcon} label="Expand" cost={prices.expand} disabled={busy} onClick={() => setTool("expand")} />
                  <Row icon={SquareDashedMousePointer} label="Remove background" cost={prices.cutout} disabled={busy} onClick={() => edit({ tool: "cutout" })} />
                  {Math.max(size.w, size.h) < 4096 && <Row icon={Sparkles} label="Enlarge to 4K" cost={prices.upscale} disabled={busy} onClick={() => edit({ tool: "upscale" })} />}
                </>
              )}
              {picture && !local && <Row icon={Scaling} label="Resize" disabled={busy} onClick={() => setTool("resize")} />}
              {picture && !local && <Row icon={SlidersHorizontal} label="Crop and adjust" disabled={busy} onClick={() => setTool("adjust")} />}
              {picture && prices && editor && <Row icon={Images} label="New versions" cost={editor.credits * 2} disabled={busy} onClick={versions} />}
              {picture && prices && !videoLocked(credits) && <Row icon={Clapperboard} label="Animate" onClick={animate} />}
              {picture && prices && <Row icon={ImageIcon} label="Use in a new image" onClick={() => (addAssets("refs", [asset]), go("/image"))} />}
              {asset.kind === "video" && !local && (
                <>
                  <a className={PANEL} href={editorHref(asset)}>
                    <Scissors className="size-4 shrink-0" /> Trim and edit
                  </a>
                  {prices && !videoLocked(credits) && <Row icon={Clapperboard} label="Continue the shot" disabled={grabbing} onClick={() => grab("go on")} />}
                  <Row icon={Film} label="Save this frame" disabled={grabbing} onClick={() => grab("keep")} />
                </>
              )}
            </div>
            <div className="-mx-1 mt-2 border-t border-[var(--line)] pt-2">
              {picture && !local && <Row icon={Palette} label="Open in Canva" onClick={() => toCanva(asset)} />}
              {picture && !local && <Row icon={Copy} label="Copy image" onClick={() => copyImage(asset)} />}
              {!local && <Row icon={Link2} label="Copy link" onClick={() => copyLink(asset)} />}
              {picture && !local && (
                <a className={PANEL} href={editorHref(asset)}>
                  <Scissors className="size-4 shrink-0" /> Open in Editor
                </a>
              )}
              <BoardPicker items={() => [{ asset, prompt: text }]} className={PANEL} />
              {managed && (
                <>
                  <FolderMenu now={asset.folder} onPick={(folder) => mark({ folder })} className={PANEL}>
                    <Folder className="size-4 shrink-0" /> <span className="min-w-0 flex-1 truncate">{asset.folder ?? "Move to folder"}</span>
                  </FolderMenu>
                  <Row icon={Trash2} label="Delete" onClick={bin} />
                </>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  )
}

function Row({ icon: Icon, label, cost, onClick, disabled }: { icon: typeof Brush; label: string; cost?: number; onClick: () => void; disabled?: unknown }) {
  return (
    <button type="button" className={PANEL} onClick={onClick} disabled={Boolean(disabled)}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {cost !== undefined && <span className="shrink-0 text-[12.5px] text-[var(--faint)]">{creditLabel(cost)}</span>}
    </button>
  )
}

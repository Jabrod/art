"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowDownUp, Download, Folder as FolderIcon, FolderPlus, Heart, Loader2, MoreHorizontal, Pencil, RotateCcw, Search, Trash2, Upload } from "lucide-react"
import type { MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { assetsKey, firstAssets, keep, kept, useKept } from "@/lib/kept"
import { after, change, removeForGood, uploadAll, useNews } from "@/lib/library"
import { downloadAsset } from "@/lib/media"
import { usePresence } from "@/lib/motion"
import { store, type AssetFilter, type Folder, type LibraryAsset } from "@/lib/store"
import { useViewer } from "@/lib/viewer"
import { AddMedia } from "@/components/studio/AddMedia"
import { FolderMenu } from "@/components/studio/FolderMenu"
import { Rows, Tile, Waiting } from "@/components/studio/Gallery"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { Close } from "@/components/ui/Close"
import { Confirm, type Question } from "@/components/ui/Confirm"
import { Empty } from "@/components/ui/KindArt"
import { Popover } from "@/components/ui/Popover"
import { Segmented } from "@/components/ui/Segmented"

const TABS: { value: MediaKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "audio", label: "Voice" },
]
const EVERYTHING = "image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,audio/*"
const DRAG = "text/jabrod-files"
const PAGE = 60

/** Every file that matches, page by page. */
async function every(filter: AssetFilter) {
  const all: LibraryAsset[] = []
  for (;;) {
    const page = await store.listAssets(undefined, all.at(-1)?.createdAt, filter)
    all.push(...page)
    if (page.length < PAGE) return all
  }
}
const inTurns = async (all: LibraryAsset[], run: (some: LibraryAsset[]) => Promise<unknown>) => {
  for (let i = 0; i < all.length; i += 200) await run(all.slice(i, i + 200))
}

export default function LibraryPage() {
  const toast = useApp((s) => s.toast)
  const managed = useApp((s) => s.models?.features?.includes("library")) ?? false
  const [tab, setTab] = useState<MediaKind | "all">("all")
  const [typed, setTyped] = useState("")
  const [q, setQ] = useState("")
  const [only, setOnly] = useState<{ favourite?: boolean; uploads?: boolean; oldest?: boolean; bin?: boolean; folder?: string }>({})
  const kind = tab === "all" ? undefined : tab
  const filter = useMemo<AssetFilter>(() => ({ ...only, q: q || undefined }), [only, q])
  const plainList = !Object.values(filter).some(Boolean)
  const key = plainList ? assetsKey(kind) : `${assetsKey(kind)}:${JSON.stringify(filter)}`
  const failed = (e: unknown) => {
    setAssets((cur) => cur ?? [])
    toast(e instanceof Error ? e.message : "Couldn't load your Library.", "error")
  }
  const [assets, setAssets] = useKept<LibraryAsset[]>(key, () => store.listAssets(kind, undefined, filter), failed, plainList ? firstAssets(kind) : undefined)
  const [folders, setFolders] = useState<Folder[]>(() => kept<Folder[]>("folders") ?? [])
  const [end, setEnd] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const more = end !== key && assets !== null && assets.length >= PAGE
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const last = useRef<string | null>(null)
  const [ask, setAsk] = useState<Question | null>(null)
  const [uploading, setUploading] = useState<{ done: number; of: number } | null>(null)
  const [over, setOver] = useState(false)
  const foot = useRef<HTMLDivElement>(null)
  const chosen = useMemo(() => (assets ?? []).filter((a) => picked.has(a.id)), [assets, picked])
  const bar = usePresence(chosen.length ? chosen : null)

  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 220)
    return () => clearTimeout(t)
  }, [typed])
  useEffect(() => {
    setPicked(new Set())
    last.current = null
  }, [key])

  const loadFolders = useCallback(() => {
    if (managed) store.listFolders().then((f) => setFolders(keep("folders", f))).catch(() => undefined)
  }, [managed])
  useEffect(loadFolders, [loadFolders])

  const belongs = useCallback(
    (a: LibraryAsset) =>
      (!kind || a.kind === kind) &&
      Boolean(a.deletedAt) === Boolean(filter.bin) &&
      (!filter.favourite || Boolean(a.favourite)) &&
      (!filter.uploads || a.source === "upload") &&
      (!filter.folder || a.folder === filter.folder) &&
      (!filter.q || `${a.name} ${a.prompt} ${a.folder}`.toLowerCase().includes(filter.q.toLowerCase())),
    [kind, filter],
  )
  useNews((n) => {
    setAssets((cur) => cur && after(cur, filter.oldest ? { ...n, added: undefined } : n, belongs))
    if (n.changed || n.gone) loadFolders()
  })

  const loadMore = useCallback(async () => {
    if (!assets?.length || loading) return
    setLoading(true)
    try {
      const page = await store.listAssets(kind, assets[assets.length - 1].createdAt, filter)
      setAssets((cur) => {
        const have = new Set(cur?.map((a) => a.id))
        return [...(cur ?? []), ...page.filter((a) => !have.has(a.id))]
      })
      if (page.length < PAGE) setEnd(key)
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't load more.", "error")
      setEnd(key)
    } finally {
      setLoading(false)
    }
  }, [assets, loading, kind, filter, key, setAssets, toast])
  useEffect(() => {
    if (!more || !foot.current) return
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && loadMore(), { rootMargin: "900px" })
    watch.observe(foot.current)
    return () => watch.disconnect()
  }, [more, loadMore])

  const select = useCallback(
    (a: LibraryAsset, range: boolean) => {
      const list = assets ?? []
      const from = range && last.current ? list.findIndex((x) => x.id === last.current) : -1
      const to = list.findIndex((x) => x.id === a.id)
      setPicked((cur) => {
        const next = new Set(cur)
        if (from >= 0) for (const x of list.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(x.id)
        else if (!next.delete(a.id)) next.add(a.id)
        return next
      })
      last.current = a.id
    },
    [assets],
  )
  const clear = () => setPicked(new Set())
  const act = async (files: LibraryAsset[], what: Parameters<typeof change>[1], done: string) => {
    clear()
    let ok = true
    await inTurns(files, async (some) => (ok = (await change(some, what)) && ok))
    if (ok) toast(done, "ok")
  }
  const count = (n: number) => `${n} file${n === 1 ? "" : "s"}`
  const bin = (files: LibraryAsset[]) => act(files, { deleted: true }, `${count(files.length)} moved to the bin.`)
  const forGood = (files: LibraryAsset[]) => setAsk({ title: `Delete ${count(files.length)} for good?`, body: "They also disappear from any board or link that uses them. This can't be undone.", yes: "Delete", onYes: () => (clear(), void inTurns(files, removeForGood)) })

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (useViewer.getState().asset || /TEXTAREA|INPUT|SELECT/.test((e.target as Element).tagName) || document.querySelector("[aria-modal=true]")) return
      if (e.key === "Escape" && picked.size) clear()
      else if ((e.key === "Delete" || e.key === "Backspace") && chosen.length && !filter.bin) bin(chosen)
      else if (e.key === "a" && (e.ctrlKey || e.metaKey) && managed && assets?.length) {
        e.preventDefault()
        setPicked(new Set(assets.map((a) => a.id)))
      }
    }
    document.addEventListener("keydown", press)
    return () => document.removeEventListener("keydown", press)
  })

  const take = async (files: File[]) => {
    setUploading({ done: 0, of: files.length })
    const made = await uploadAll(files, (done) => setUploading({ done, of: files.length }))
    setUploading(null)
    if (made.length && filter.folder) await change(made, { folder: filter.folder })
    if (made.length) toast(`${count(made.length)} added.`, "ok")
  }
  const dragged = (e: React.DragEvent) => {
    try {
      const ids = new Set<string>(JSON.parse(e.dataTransfer.getData(DRAG) || "[]"))
      return (assets ?? []).filter((a) => ids.has(a.id))
    } catch {
      return []
    }
  }

  const renameFolder = async (from: string, to: string) => {
    const files = await every({ folder: from })
    await inTurns(files, (some) => change(some, { folder: to }))
    setOnly((o) => ({ ...o, folder: to }))
  }
  const dropFolder = async (name: string) => {
    const files = await every({ folder: name })
    setOnly({})
    await inTurns(files, (some) => change(some, { folder: null }))
  }

  const open = useViewer((s) => s.open)
  const onOpen = useCallback((a: LibraryAsset) => open(a, assets ?? []), [open, assets])
  const onFavourite = useCallback((a: LibraryAsset) => void change([a], { favourite: !a.favourite }), [])
  const onDrag = useCallback(
    (a: LibraryAsset, e: React.DragEvent) => {
      const ids = picked.has(a.id) ? [...picked] : [a.id]
      e.dataTransfer.setData(DRAG, JSON.stringify(ids))
      e.dataTransfer.effectAllowed = "move"
    },
    [picked],
  )

  return (
    <div
      className="relative h-full"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        setOver(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        void take([...e.dataTransfer.files])
      }}
    >
      <div className="h-full overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[1500px] px-4 pb-32 pt-8 sm:px-8 sm:pt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-display text-5xl sm:text-6xl">{only.bin ? "Bin" : (only.folder ?? "Library")}</h1>
            <div className="flex items-center gap-2">
              {only.bin && Boolean(assets?.length) && (
                <button type="button" className="btn-ghost !h-10" onClick={async () => forGood(await every({ bin: true }))}>
                  <Trash2 className="size-4" /> Empty bin
                </button>
              )}
              {only.folder && <FolderActions name={only.folder} onRename={(to) => void renameFolder(only.folder!, to)} onDrop={() => void dropFolder(only.folder!)} />}
              {!only.bin && (
                <AddMedia label="Add files" align="right" accept={EVERYTHING} library={false} className="btn-primary" onFiles={(f) => void take(f)} onAssets={(a) => only.folder && void change(a, { folder: only.folder })}>
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  {uploading ? `${Math.min(uploading.of, Math.floor(uploading.done) + 1)} of ${uploading.of}` : "Add"}
                </AddMedia>
              )}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-2">
            <Segmented label="Show" value={tab} onChange={setTab} items={TABS} />
            {managed && (
              <>
                <label className="field flex h-11 min-w-[180px] flex-1 items-center gap-2.5 !rounded-full !px-4 focus-within:border-blue sm:max-w-xs">
                  <Search className="size-4 shrink-0 text-[var(--faint)]" aria-hidden />
                  <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search" aria-label="Search your Library" className="h-full min-w-0 flex-1 bg-transparent text-[14px] max-sm:text-[16px]" />
                  {typed && <Close small label="Clear search" className="-mr-2" onClick={() => setTyped("")} />}
                </label>
                <Toggle on={only.favourite} onClick={() => setOnly((o) => ({ ...o, favourite: !o.favourite }))}><Heart className="size-3.5" /> Favourites</Toggle>
                <Toggle on={only.uploads} onClick={() => setOnly((o) => ({ ...o, uploads: !o.uploads }))}><Upload className="size-3.5" /> Uploads</Toggle>
                <button type="button" className="chip" onClick={() => setOnly((o) => ({ ...o, oldest: !o.oldest }))}>
                  <ArrowDownUp className="size-3.5" /> {only.oldest ? "Oldest" : "Newest"}
                </button>
              </>
            )}
          </div>

          {managed && (
            <div role="group" aria-label="Folders" className="-mx-1 mt-4 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
              <Shelf on={!only.folder && !only.bin} onClick={() => setOnly((o) => ({ ...o, folder: undefined, bin: undefined }))}>All files</Shelf>
              {folders.map((f) => (
                <Shelf key={f.name} on={only.folder === f.name} onClick={() => setOnly((o) => ({ ...o, bin: undefined, folder: f.name }))} onFiles={(e) => { const files = dragged(e); if (files.length) void act(files, { folder: f.name }, `Moved to ${f.name}.`) }}>
                  <FolderIcon className="size-3.5" /> <span className="max-w-40 truncate">{f.name}</span> <span className="text-[var(--faint)]">{f.files}</span>
                </Shelf>
              ))}
              <Shelf on={Boolean(only.bin)} onClick={() => setOnly({ bin: true })} onFiles={(e) => { const files = dragged(e); if (files.length) void bin(files) }}>
                <Trash2 className="size-3.5" /> Bin
              </Shelf>
            </div>
          )}

          <div className="mt-6">
            {assets === null ? (
              <Waiting />
            ) : assets.length === 0 ? (
              q ? <p className="py-24 text-center text-[15px] text-[var(--muted)]">Nothing called that</p> : <Empty kind={tab === "all" ? "library" : tab} title={only.bin ? "The bin is empty" : "Nothing here yet"} />
            ) : (
              <Rows key={key} className="fade">
                {assets.map((a, i) => (
                  <Tile key={a.id} first={i < 12} asset={a} onOpen={onOpen} onFavourite={managed && !only.bin ? onFavourite : undefined} onSelect={managed ? select : undefined} selected={picked.has(a.id)} selecting={chosen.length > 0} onDrag={managed ? onDrag : undefined} />
                ))}
              </Rows>
            )}
            {more && (
              <div ref={foot} className="grid h-24 place-items-center" role="status" aria-label="Loading more">
                <Loader2 className="size-5 animate-spin text-[var(--muted)]" />
              </div>
            )}
          </div>
        </div>
      </div>

      {bar.shown && (
        <div data-leaving={bar.leaving} className="sheet absolute inset-x-0 bottom-0 z-40 mx-auto flex w-fit max-w-full items-center gap-1 rounded-full border border-[var(--line-strong)] bg-paper-2 p-1.5 shadow-[var(--lift-high)] max-sm:bottom-[max(12px,env(safe-area-inset-bottom))] sm:bottom-6" role="toolbar" aria-label="Selected files">
          <Close label="Clear selection" onClick={clear} />
          <span className="whitespace-nowrap px-2 text-[14px] font-medium tabular-nums">{bar.shown.length}<span className="max-sm:hidden"> selected</span></span>
          {only.bin ? (
            <>
              <button type="button" className={BAR} onClick={() => void act(chosen, { deleted: false }, `${count(chosen.length)} put back.`)}><RotateCcw className="size-4" /> Put back</button>
              <button type="button" className={BAR} onClick={() => forGood(chosen)}><Trash2 className="size-4" /> Delete</button>
            </>
          ) : (
            <>
              <button type="button" className={BAR} aria-label="Favourite" title="Favourite" onClick={() => void act(chosen, { favourite: !chosen.every((a) => a.favourite) }, chosen.every((a) => a.favourite) ? "Taken out of favourites." : "Added to favourites.")}><Heart className="size-4" /></button>
              <FolderMenu align="right" className={BAR} onPick={(folder) => void act(chosen, { folder }, folder ? `Moved to ${folder}.` : "Taken out of the folder.")} now={only.folder}><FolderPlus className="size-4" /> <span className="max-sm:hidden">Folder</span></FolderMenu>
              <BoardPicker items={() => chosen.map((asset) => ({ asset, prompt: asset.prompt }))} label="" className={BAR} align="right" />
              <button type="button" className={BAR} aria-label="Download" title="Download" onClick={() => chosen.forEach((a, i) => setTimeout(() => downloadAsset(a), i * 400))}><Download className="size-4" /></button>
              <button type="button" className={BAR} aria-label="Delete" title="Delete" onClick={() => void bin(chosen)}><Trash2 className="size-4" /></button>
            </>
          )}
        </div>
      )}
      {over && (
        <div className="fade pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-3xl border-2 border-dashed border-blue bg-black/70">
          <p className="font-display text-3xl">Drop to add</p>
        </div>
      )}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </div>
  )
}

const BAR = "inline-flex h-10 items-center gap-2 rounded-full px-3 text-[13.5px] font-medium text-ink/90 transition-colors hover:bg-ink/10 hover:text-ink"

const Toggle = ({ on, ...rest }: { on?: boolean } & React.ComponentProps<"button">) => <button type="button" aria-pressed={Boolean(on)} className={`chip ${on ? "chip-active" : ""}`} {...rest} />

/** A folder to look in, and to drop files on. */
function Shelf({ on, onClick, onFiles, children }: { on: boolean; onClick: () => void; onFiles?: (e: React.DragEvent) => void; children: React.ReactNode }) {
  const [over, setOver] = useState(false)
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      onDragOver={(e) => {
        if (!onFiles || !e.dataTransfer.types.includes(DRAG)) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false)
        if (!e.dataTransfer.types.includes(DRAG)) return
        e.preventDefault()
        onFiles?.(e)
      }}
      className={`chip shrink-0 ${on ? "!bg-ink !text-on [&_span]:!text-on" : ""} ${over ? "!bg-blue !text-on" : ""}`}
    >
      {children}
    </button>
  )
}

function FolderActions({ name, onRename, onDrop }: { name: string; onRename: (to: string) => void; onDrop: () => void }) {
  const [to, setTo] = useState(name)
  useEffect(() => setTo(name), [name])
  return (
    <Popover label="Folder" align="right" className="btn-ghost !h-10 !px-3" button={<MoreHorizontal className="size-4" />}>
      {(close) => (
        <>
          <form
            className="flex items-center gap-1.5 p-1"
            onSubmit={(e) => {
              e.preventDefault()
              close()
              if (to.trim() && to.trim() !== name) onRename(to.trim())
            }}
          >
            <input value={to} onChange={(e) => setTo(e.target.value)} maxLength={60} aria-label="Folder name" className="field h-9 min-w-0 flex-1 text-[14px] max-sm:text-[16px]" />
            <button className="icon-btn !size-9" aria-label="Rename folder" title="Rename folder"><Pencil className="size-4" /></button>
          </form>
          <button type="button" className="menu-item" onClick={() => (close(), onDrop())}>
            <Trash2 className="size-3.5" /> Remove folder, keep files
          </button>
        </>
      )}
    </Popover>
  )
}

"use client"

/** Bringing files in: from this device, from the Library, or by link. */
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { FolderOpen, Link2, Loader2, Search, Upload } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { assetsKey, firstAssets, useKept } from "@/lib/kept"
import { tell } from "@/lib/library"
import { usePresence } from "@/lib/motion"
import { store, type LibraryAsset } from "@/lib/store"
import { plain } from "@/lib/places"
import { Close } from "@/components/ui/Close"
import { Popover } from "@/components/ui/Popover"

export const PICTURES = "image/png,image/jpeg,image/webp,image/gif,image/avif"
const has = () => useApp.getState().models?.features?.includes("library")

export function AddMedia({ label, children, className, accept = PICTURES, multiple = true, onFiles, onAssets, library = true, align }: {
  label: string
  children: React.ReactNode
  className: string
  accept?: string
  multiple?: boolean
  onFiles: (files: File[]) => void
  /** files that are in the Library already */
  onAssets: (assets: LibraryAsset[]) => void
  library?: boolean
  align?: "left" | "right"
}) {
  const input = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState(false)
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ""
          if (files.length) onFiles(files)
        }}
      />
      <Popover label={label} button={children} className={className} align={align} panel="w-72">
        {(close) => (
          <>
            <button type="button" className="menu-item" onClick={() => (close(), input.current?.click())}>
              <Upload className="size-4" /> Upload
            </button>
            {library && (
              <button type="button" className="menu-item" onClick={() => (close(), setPicking(true))}>
                <FolderOpen className="size-4" /> From Library
              </button>
            )}
            {has() && <ByLink onDone={(a) => (close(), onAssets([a]))} />}
          </>
        )}
      </Popover>
      {picking && <PickImage onClose={() => setPicking(false)} onPick={(a) => (setPicking(false), onAssets([a]))} />}
    </>
  )
}

function ByLink({ onDone }: { onDone: (a: LibraryAsset) => void }) {
  const [url, setUrl] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  return (
    <form
      className="mt-1 border-t border-[var(--line)] p-1.5 pt-2.5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!url.trim() || busy) return
        setBusy(true)
        setError("")
        try {
          const asset = await store.importLink(url.trim())
          tell({ added: [asset] })
          onDone(asset)
        } catch (x) {
          setError(x instanceof Error ? x.message : "That link didn't open.")
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="flex items-center gap-1.5">
        <input value={url} onChange={(e) => (setUrl(e.target.value), setError(""))} inputMode="url" placeholder="Paste a link" aria-label="Paste a link" aria-invalid={Boolean(error)} className="field h-9 min-w-0 flex-1 text-[14px] max-sm:text-[16px]" />
        <button className="icon-btn !size-9" aria-label="Add from link" title="Add from link" disabled={!url.trim() || busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
        </button>
      </div>
      {error && <p role="alert" className="px-1 pt-2 text-[12.5px] leading-5 text-act">{error}</p>}
    </form>
  )
}

/** The Library's images, to pick one. */
export function PickImage({ onPick, onClose }: { onPick: (a: LibraryAsset) => void; onClose: () => void }) {
  const [q, setQ] = useState("")
  const [found, setFound] = useState<LibraryAsset[] | null>(null)
  const [all] = useKept<LibraryAsset[]>(assetsKey("image"), () => store.listAssets("image"), undefined, firstAssets("image"))
  const { leaving } = usePresence(true)
  const list = q.trim() ? found : all
  useEffect(() => {
    const words = q.trim()
    if (!words) return setFound(null)
    let live = true
    const t = setTimeout(() => store.listAssets("image", undefined, { q: words }).then((a) => live && setFound(a)).catch(() => live && setFound([])), 220)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q])
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener("keydown", esc, true)
    return () => {
      document.removeEventListener("keydown", esc, true)
      back?.focus?.()
    }
  }, [onClose])
  return createPortal(
    <div data-leaving={leaving} className="fade fixed inset-0 z-[96] grid place-items-center bg-black/65 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Pick an image" className="sheet flex h-[min(640px,100%)] w-full max-w-3xl flex-col rounded-3xl border border-[var(--line-strong)] bg-paper-2 shadow-[var(--lift-high)]">
        <div className="flex items-center gap-3 p-4">
          <label className="field flex h-11 min-w-0 flex-1 items-center gap-2.5 focus-within:border-blue">
            <Search className="size-4 shrink-0 text-[var(--faint)]" aria-hidden />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your images" aria-label="Search your images" className="h-full min-w-0 flex-1 bg-transparent text-[15px] max-sm:text-[16px]" />
          </label>
          <Close onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 scroll-thin">
          {list?.length === 0 && <p className="py-16 text-center text-[14px] text-[var(--muted)]">{q ? "No image like that" : "No images yet"}</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {list?.map((a) => (
              <button key={a.id} type="button" onClick={() => onPick(a)} aria-label={plain(a.prompt) || a.name || "Image"} className="group aspect-square overflow-hidden rounded-xl bg-paper-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.thumb ?? a.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

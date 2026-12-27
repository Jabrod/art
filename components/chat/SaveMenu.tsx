"use client"

/** Saves an artifact in the formats it has. With one format it saves at once. */
import { useEffect, useRef, useState } from "react"
import { Download, Loader2 } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { fileName, formatsOf, type Artifact, type Format } from "@/lib/artifacts"
import { usePresence } from "@/lib/motion"

const LABEL: Record<Format, string> = { zip: "Project", pdf: "PDF", docx: "Word", xlsx: "Excel", pptx: "PowerPoint", source: "" }

function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = href
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 30_000)
}

/** What is saved from a project: all of it as it is now, or the file that is open. */
export interface Open {
  files: Record<string, string>
  path: string
}

export async function save(a: Artifact, code: string, format: Format, printLive: () => void, open?: Open) {
  if (format === "zip") return saveBlob(await (await import("@/lib/project")).projectZip(open!.files, a.title, a.folder!), `${a.folder}.zip`)
  if (format === "source" && open) return saveBlob(new Blob([code], { type: "text/plain" }), open.path.split("/").pop()!)
  if (format === "source") return saveBlob(new Blob([a.view === "table" ? `\uFEFF${code}` : code], { type: "text/plain" }), fileName(a))
  if (format !== "pdf") {
    const office = await import("@/lib/office")
    const make = { docx: office.wordFile, xlsx: office.excelFile, pptx: office.powerpointFile }[format]
    return saveBlob(await make(a.title, code), fileName({ ...a, ext: format }))
  }
  if (a.view === "html" || a.view === "svg" || a.view === "react" || a.view === "project") return printLive()
  const [{ printPages }, { Slides, SLIDE_CSS, TablePaper }, { Markdown }] = await Promise.all([import("@/lib/print"), import("./Papers"), import("./Markdown")])
  const name = fileName({ ...a, ext: "pdf" }).replace(/\.pdf$/, "")
  if (a.view === "slides") return printPages(name, <Slides code={code} />, "slides", SLIDE_CSS)
  return printPages(name, a.view === "table" ? <TablePaper title={a.title} code={code} /> : <Markdown text={code} paper />, "doc")
}

export function SaveMenu({ artifact: a, code, open: file, onPrint }: { artifact: Artifact; code: string; open?: Open; /** prints the running preview */ onPrint: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const menu = usePresence(open)
  const formats = formatsOf(a)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    // before the panel's own Escape, which closes the panel
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      setOpen(false)
      box.current?.querySelector("button")?.focus()
    }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc, true)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc, true)
    }
  }, [open])

  const pick = async (format: Format) => {
    setOpen(false)
    setBusy(true)
    try {
      await save(a, code, format, onPrint, file)
    } catch {
      useApp.getState().toast("That file couldn't be saved. Try again.", "error")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={box} className="relative">
      <button className="btn-primary !h-8 !gap-1.5 !px-3.5 !text-[13px]" disabled={busy || !a.complete} onClick={() => (formats.length > 1 ? setOpen((o) => !o) : pick(formats[0]))} aria-haspopup={formats.length > 1 ? "menu" : undefined} aria-expanded={formats.length > 1 ? open : undefined}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />} Save
      </button>
      {menu.shown && (
        <div role="menu" aria-label="Save as" data-leaving={menu.leaving} className="menu pop absolute right-0 top-full z-50 mt-2 w-44">
          {formats.map((f) => (
            <button key={f} role="menuitem" className="menu-item justify-between" onClick={() => pick(f)}>
              {LABEL[f] || (a.view === "markdown" || a.view === "slides" ? "Markdown" : file ? "This file" : a.ext.toUpperCase())}
              <span className="text-[12px] text-[var(--faint)]">.{f === "source" ? (file ? file.path.split(".").pop() : a.ext) : f}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

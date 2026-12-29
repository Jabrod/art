"use client"

import { useEffect, useState } from "react"
import { Check, Folder as FolderIcon, FolderMinus, Plus } from "lucide-react"
import { keep, kept } from "@/lib/kept"
import { store, type Folder } from "@/lib/store"
import { Popover } from "@/components/ui/Popover"

/** Puts files in a folder, a new one or one there is. */
export function FolderMenu({ now, onPick, className, children, align }: { now?: string; onPick: (folder: string | null) => void; className: string; children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <Popover label="Move to folder" button={children} className={className} align={align}>
      {(close) => <List now={now} onPick={(f) => (close(), onPick(f))} />}
    </Popover>
  )
}

function List({ now, onPick }: { now?: string; onPick: (folder: string | null) => void }) {
  const [folders, setFolders] = useState<Folder[]>(kept<Folder[]>("folders") ?? [])
  const [name, setName] = useState("")
  useEffect(() => {
    store.listFolders().then((f) => setFolders(keep("folders", f))).catch(() => undefined)
  }, [])
  const wanted = name.trim()
  return (
    <>
      <form
        className="flex items-center gap-1.5 p-1"
        onSubmit={(e) => {
          e.preventDefault()
          if (wanted) onPick(wanted)
        }}
      >
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="New folder" aria-label="New folder" className="field h-9 min-w-0 flex-1 text-[14px] max-sm:text-[16px]" />
        <button className="icon-btn !size-9" aria-label="Create folder" title="Create folder" disabled={!wanted}>
          <Plus className="size-4" />
        </button>
      </form>
      <div className="max-h-56 overflow-y-auto scroll-thin">
        {folders.filter((f) => f.name.toLowerCase().includes(wanted.toLowerCase())).map((f) => (
          <button key={f.name} type="button" className="menu-item" onClick={() => onPick(f.name)}>
            <FolderIcon className="size-3.5 shrink-0" /> <span className="min-w-0 flex-1 truncate">{f.name}</span>
            {f.name === now && <Check className="size-4 text-blue" />}
          </button>
        ))}
        {now && (
          <button type="button" className="menu-item" onClick={() => onPick(null)}>
            <FolderMinus className="size-3.5" /> Take out of folder
          </button>
        )}
      </div>
    </>
  )
}

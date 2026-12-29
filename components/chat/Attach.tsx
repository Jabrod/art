"use client"

/** What goes with a message: files, skills and web search. The + menu, and what is on, above the words. */
import { useEffect, useRef, useState } from "react"
import { Blocks, FileText, Globe, Loader2, PanelRight, Paperclip, Plus, Sparkles, SquareDashedMousePointer, X } from "lucide-react"
import { usePresence } from "@/lib/motion"
import type { Skill } from "@/lib/skills"
import type { ChatFeature, ChatFile, ConnectedApp } from "@/lib/store"

/** A file on its way into a message. One file can become several (the pages of a scan). */
export interface Attachment {
  id: string
  name: string
  preview?: string
  /** picked from a page, not a file */
  part?: true
  /** the picture open beside the chat, which the message is about */
  about?: true
  /** absent while it is being read */
  files?: ChatFile[]
}

export interface Extras {
  features: ChatFeature[]
  attached: Attachment[]
  onAttach: (files: File[]) => void
  onDetach: (id: string) => void
  skills: Skill[]
  onSkill: (s: Skill) => void
  onSkills: () => void
  search: boolean
  onSearch: (on: boolean) => void
  apps: ConnectedApp[]
  onApps: () => void
  /** opens the browser beside the chat */
  onBrowser?: () => void
}

export function PlusMenu({ features, onAttach, onSkills, search, onSearch, skills, apps, onApps, onBrowser }: Extras) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const menu = usePresence(open)
  const [below, setBelow] = useState(false)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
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

  if (!features.some((f) => f !== "edit" && f !== "tools")) return null
  const pick = (run: () => void) => () => {
    setOpen(false)
    run()
  }
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="chip !w-9 justify-center !px-0"
        aria-label="Add files, skills, apps or web search"
        title="Add"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setBelow((box.current?.getBoundingClientRect().top ?? 999) < 270)
          setOpen((o) => !o)
        }}
      >
        <Plus className={`size-[18px] transition-transform duration-300 ${open ? "rotate-45" : ""}`} />
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Files to attach"
        onChange={(e) => {
          onAttach([...(e.target.files ?? [])])
          e.target.value = ""
        }}
      />
      {menu.shown && (
        <div role="menu" aria-label="Add" data-leaving={menu.leaving} className={`menu pop absolute left-0 z-50 w-56 ${below ? "top-full mt-2 origin-top-left" : "bottom-full mb-2 origin-bottom-left"}`}>
          {features.includes("files") && (
            <button type="button" role="menuitem" className="menu-item" onClick={pick(() => input.current?.click())}>
              <Paperclip className="size-4 text-act" /> Attach files
            </button>
          )}
          {features.includes("skills") && (
            <button type="button" role="menuitem" className="menu-item" onClick={pick(onSkills)}>
              <Sparkles className="size-4 text-blue" /> Skills
              <span className="ml-auto text-[12px] text-[var(--faint)]">{skills.length ? `${skills.length} on` : "/"}</span>
            </button>
          )}
          {features.includes("apps") && (
            <button type="button" role="menuitem" className="menu-item" onClick={pick(onApps)}>
              <Blocks className="size-4 text-ink" /> Apps
              {apps.length > 0 && <span className="ml-auto text-[12px] text-[var(--faint)]">{apps.length} on</span>}
            </button>
          )}
          {onBrowser && (
            <button type="button" role="menuitem" className="menu-item" onClick={pick(onBrowser)}>
              <PanelRight className="size-4" /> Browser
            </button>
          )}
          {features.includes("search") && (
            <button type="button" role="menuitemcheckbox" aria-checked={search} className="menu-item" onClick={pick(() => onSearch(!search))}>
              <Globe className="size-4" /> Web search
              <span aria-hidden className={`ml-auto h-[18px] w-8 rounded-full p-0.5 transition-colors ${search ? "bg-blue" : "bg-ink/20"}`}>
                <span className={`block size-3.5 rounded-full bg-white transition-transform ${search ? "translate-x-3.5" : ""}`} />
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Chip({ icon, label, onRemove, busy, picture, blue }: { icon: React.ReactNode; label: string; onRemove: () => void; busy?: boolean; picture?: string; blue?: boolean }) {
  return (
    <span className={`pop group/chip inline-flex h-10 max-w-60 items-center gap-2 rounded-xl py-1 pl-1.5 pr-1 text-[13px] font-medium ${blue ? "bg-blue/15 text-blue" : "bg-ink/[0.09] text-ink"}`}>
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture} alt="" className={`size-7 rounded-lg object-cover transition-opacity ${busy ? "opacity-50" : ""}`} />
      ) : (
        <span className="grid size-7 shrink-0 place-items-center">{busy ? <Loader2 className="size-4 animate-spin" aria-label="Reading" /> : icon}</span>
      )}
      <span className="truncate">{label}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="grid size-7 shrink-0 place-items-center rounded-lg opacity-70 transition-[opacity,background-color] hover:bg-ink/10 hover:opacity-100">
        <X className="size-3.5" />
      </button>
    </span>
  )
}

/** Everything that is on, above the words. */
export function OnMessage({ attached, onDetach, skills, onSkill, search, onSearch }: Extras) {
  if (!attached.length && !skills.length && !search) return null
  return (
    <div className="flex flex-wrap gap-1.5 px-1.5 pb-1.5 pt-1">
      {attached.map((a) => (
        <Chip key={a.id} blue={a.part} icon={a.part ? <SquareDashedMousePointer className="size-4" /> : <FileText className="size-4" />} label={a.files?.some((f) => f.kind === "text" && f.cut) ? `${a.name} (first part)` : a.name} busy={!a.files} picture={a.preview} onRemove={() => onDetach(a.id)} />
      ))}
      {skills.map((s) => (
        <Chip key={s.id} blue icon={<Sparkles className="size-4" />} label={s.name} busy={!s.text} onRemove={() => onSkill(s)} />
      ))}
      {search && <Chip blue icon={<Globe className="size-4" />} label="Web search" onRemove={() => onSearch(false)} />}
    </div>
  )
}

/** The skills that match what follows a "/", above the composer. Arrows move, Enter picks. */
export function SkillSuggest({ list, at, onPick, onAll }: { list: Skill[]; at: number; onPick: (s: Skill) => void; onAll: () => void }) {
  return (
    <div role="listbox" id="skill-suggest" aria-label="Skills" className="menu pop absolute bottom-full left-0 z-50 mb-2 w-[min(360px,calc(100vw-32px))] origin-bottom-left">
      {list.map((s, i) => (
        <button key={s.id} id={`skill-${i}`} type="button" role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(s)} className={`menu-item ${i === at ? "bg-ink/[0.1] !text-ink" : ""}`}>
          <Sparkles className="size-4 shrink-0 text-blue" />
          <span className="shrink-0 font-medium">{s.name}</span>
          <span className="truncate text-[12.5px] text-[var(--faint)]">{s.line}</span>
        </button>
      ))}
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onAll} className="menu-item text-blue">
        <Plus className="size-4" /> All skills
      </button>
    </div>
  )
}

/** On a message that was sent. */
export function Sent({ files = [], skills = [], search, onView }: { files?: ChatFile[]; skills?: string[]; search?: boolean; /** opens a picture that was sent */ onView?: (a: { id: string; kind: "image"; url: string; name: string }) => void }) {
  if (!files.length && !skills.length && !search) return null
  const tag = "inline-flex h-8 max-w-60 items-center gap-1.5 rounded-lg px-2.5 text-[13px]"
  return (
    <div className="mb-1.5 flex max-w-[85%] flex-wrap justify-end gap-1.5">
      {files.map((f, i) =>
        f.kind === "image" && f.url && f.assetId && onView ? (
          <button key={i} type="button" title={f.name} aria-label={`View ${f.name}`} onClick={() => onView({ id: f.assetId!, kind: "image", url: f.url!, name: f.name })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt="" className="max-h-44 max-w-60 rounded-2xl object-cover" />
          </button>
        ) : f.kind === "image" && f.url ? (
          <a key={i} href={f.url} target="_blank" rel="noreferrer" title={f.name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={f.name} className="max-h-44 max-w-60 rounded-2xl object-cover" />
          </a>
        ) : (
          <span key={i} className={`${tag} bg-paper-3 text-ink`}>
            <FileText className="size-3.5 shrink-0" /> <span className="truncate">{f.name}</span>
          </span>
        ),
      )}
      {skills.map((s) => (
        <span key={s} className={`${tag} bg-blue/15 text-blue`}>
          <Sparkles className="size-3.5 shrink-0" /> <span className="truncate">{s}</span>
        </span>
      ))}
      {search && (
        <span className={`${tag} bg-blue/15 text-blue`}>
          <Globe className="size-3.5" /> Web search
        </span>
      )}
    </div>
  )
}

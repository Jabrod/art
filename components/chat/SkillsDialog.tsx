"use client"

/** Every skill a chat can use: the person's own, the Studio's, and the Marketplace's. And adding one. */
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ExternalLink, Pencil, Plus, Trash2, Upload } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { usePresence } from "@/lib/motion"
import { readSkillFile, SKILL_LIMITS, STUDIO_SKILLS, useSkills, type Skill } from "@/lib/skills"
import { Close } from "@/components/ui/Close"

export function SkillsDialog({ open, onClose, on, onSkill }: { open: boolean; onClose: () => void; on: Skill[]; onSkill: (s: Skill) => void }) {
  const { shown, leaving } = usePresence(open)
  const { mine, market, load, add, remove } = useSkills()
  const toast = useApp((s) => s.toast)
  const [q, setQ] = useState("")
  const [draft, setDraft] = useState<{ name: string; line: string; text: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    load()
    setDraft(null)
    setQ("")
    const back = document.activeElement as HTMLElement | null
    setTimeout(() => box.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), 30)
    return () => back?.focus?.()
  }, [open, load])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        if (draft) setDraft(null)
        else onClose()
      }
      if (e.key !== "Tab" || !box.current) return
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not([hidden]), textarea")]
      const edge = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === edge) {
        e.preventDefault()
        ;(e.shiftKey ? all[all.length - 1] : all[0]).focus()
      }
    }
    document.addEventListener("keydown", key, true)
    return () => document.removeEventListener("keydown", key, true)
  }, [open, onClose, draft])

  const groups = useMemo(() => {
    const has = (s: Skill) => `${s.name} ${s.line} ${s.author ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())
    return [
      { name: "Yours", list: mine.filter(has) },
      { name: "Studio", list: STUDIO_SKILLS.filter(has) },
      { name: "Marketplace", list: (market ?? []).filter(has) },
    ].filter((g) => g.list.length)
  }, [mine, market, q])

  if (!shown) return null

  const tell = (e: unknown) => toast(e instanceof Error ? e.message : "That skill couldn't be added.", "error")
  const upload = async (f?: File) => {
    if (!f) return
    try {
      const s = add(await readSkillFile(f))
      toast(`${s.name} added.`, "ok")
    } catch (e) {
      tell(e)
    }
  }
  const saveDraft = () => {
    try {
      add({ name: draft!.name.trim(), line: draft!.line.trim(), text: draft!.text.trim() })
      setDraft(null)
    } catch (e) {
      tell(e)
    }
  }

  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[95] grid place-items-center bg-black/65 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="skills-title" className="sheet relative flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-[var(--line-strong)] bg-paper shadow-[var(--lift)]">
        <Close label="Close skills" className="!absolute right-4 top-4" onClick={onClose} />
        <h2 id="skills-title" className="font-display px-5 pb-4 pt-5 text-3xl sm:px-7 sm:pt-7 sm:text-4xl">
          {draft ? "New skill" : "Skills"}
        </h2>
        {draft ? (
          <form
            className="flex min-h-0 flex-1 flex-col gap-3 px-5 pb-5 sm:px-7 sm:pb-7"
            onSubmit={(e) => {
              e.preventDefault()
              saveDraft()
            }}
          >
            <input data-autofocus autoFocus required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" aria-label="Name" className="field h-11 shrink-0 text-[15px]" />
            <input maxLength={160} value={draft.line} onChange={(e) => setDraft({ ...draft, line: e.target.value })} placeholder="What it does" aria-label="What it does" className="field h-11 shrink-0 text-[15px]" />
            <textarea required maxLength={SKILL_LIMITS.chars} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="Instructions" aria-label="Instructions" className="field min-h-48 flex-1 resize-none py-3 text-[15px] leading-6 scroll-thin sm:min-h-72" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={!draft.name.trim() || !draft.text.trim()}>Save skill</button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 px-5 pb-4 sm:px-7">
              <input data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search skills" aria-label="Search skills" className="field h-10 min-w-40 flex-1 text-[14px]" />
              <button type="button" className="btn-ghost !h-10" onClick={() => setDraft({ name: "", line: "", text: "" })}>
                <Plus className="size-4" /> Write
              </button>
              <button type="button" className="btn-ghost !h-10" onClick={() => file.current?.click()}>
                <Upload className="size-4" /> Upload
              </button>
              <input ref={file} type="file" hidden accept=".md,.txt,.zip,.skill" aria-label="A skill to upload" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = "" }} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 scroll-thin sm:px-7">
              {groups.map((g) => (
                <section key={g.name} aria-label={g.name} className="mb-6">
                  <h3 className="label mb-2">{g.name}</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {g.list.map((s) => {
                      const active = on.some((x) => x.id === s.id)
                      return (
                        <div key={s.id} className="relative">
                          <button type="button" aria-pressed={active} onClick={() => onSkill(s)} className={`flex h-full w-full items-start gap-3 rounded-2xl p-3.5 text-left transition-[background-color,box-shadow,transform] active:scale-[0.985] ${active ? "bg-blue/15 shadow-[inset_0_0_0_1.5px_var(--color-blue)]" : "bg-paper-2 shadow-[inset_0_0_0_1px_var(--line)] hover:bg-paper-3"}`}>
                            <span className="min-w-0 flex-1">
                              <span className="block pr-14 text-[15px] font-semibold text-ink">{s.name}</span>
                              <span className="mt-0.5 line-clamp-2 block text-[13px] leading-5 text-[var(--muted)]">{s.line}</span>
                              {s.author && <span className="mt-1.5 block text-[12.5px] text-[var(--faint)]">{s.author}</span>}
                            </span>
                            {!s.id.startsWith("mine/") && <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full ${active ? "bg-blue text-on" : "bg-ink/10 text-ink/70"}`}>{active ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}</span>}
                          </button>
                          {s.id.startsWith("mine/") && (
                            <span className="absolute right-2.5 top-2.5 flex">
                              <button type="button" className="icon-btn" aria-label={`Edit ${s.name}`} title="Edit" onClick={() => setDraft({ name: s.name, line: s.line, text: s.text! })}>
                                <Pencil className="size-3.5" />
                              </button>
                              <button type="button" className="icon-btn" aria-label={`Delete ${s.name}`} title="Delete" onClick={() => { if (!confirm(`Delete "${s.name}"?`)) return; if (active) onSkill(s); remove(s.id) }}>
                                <Trash2 className="size-3.5" />
                              </button>
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
              {!groups.length && <p className="py-8 text-center text-[15px] text-[var(--muted)]">No skill by that name.</p>}
              <a href="https://jabrod.com/marketplace" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-blue">
                Jabrod Marketplace <ExternalLink className="size-3.5" />
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

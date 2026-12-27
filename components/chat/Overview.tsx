"use client"

/** The sidebar at the right of a chat: what it answers with, and everything that went into it and came out of it. */
import { useMemo, useState } from "react"
import { AudioLines, Brain, ChevronRight, CircleAlert, CircleCheck, Clapperboard, Download, FileText, Globe, Image as ImageIcon, Loader2, Search, Sparkles } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { useApps } from "@/lib/apps"
import type { Artifact } from "@/lib/artifacts"
import type { AssetRef } from "@/lib/board"
import { useAssetUrl } from "@/lib/media"
import type { ChatFile, MadeFile } from "@/lib/store"
import { Close } from "@/components/ui/Close"
import type { RunState } from "./ArtifactPanel"
import type { Extras } from "./Attach"
import { fileIcon, lookOf } from "./Files"
import { Resizer } from "@/components/ui/Resizer"
import { TOP, VIEW_ICON } from "./PanelBar"
import { save } from "./SaveMenu"

export interface Source {
  url: string
  title: string
}

interface Props {
  model?: string
  effort?: string
  thinking?: boolean
  onModel?: () => void
  extras: Extras
  /** files sent in this chat */
  files: ChatFile[]
  artifacts: Artifact[]
  edits: Record<string, string>
  runs: Record<string, { state: RunState; error?: string }>
  /** files it finished */
  given: MadeFile[]
  media: (AssetRef & { prompt?: string })[]
  sources: Source[]
  onOpen: (id: string) => void
  onView: (a: AssetRef & { prompt?: string }) => void
  onSource: (url: string) => void
  /** the buttons that show and hide it */
  toggles: React.ReactNode
  /** over the chat, on small screens */
  sheet?: boolean
  leaving?: true
  onClose: () => void
}

const ROW = "flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13.5px] text-ink/90"
const PRESS = `${ROW} transition-colors hover:bg-ink/[0.07] hover:text-ink`
const VALUE = "ml-auto shrink-0 pl-2 text-[13px] text-[var(--faint)]"
/** rows shown before "Show all" */
const FEW = 6

export function Overview({ model, effort, thinking, onModel, extras, files, artifacts, edits, runs, given, media, sources, onOpen, onView, onSource, toggles, sheet, leaving, onClose }: Props) {
  const { apps, off, toggle } = useApps()
  const has = (f: Extras["features"][number]) => extras.features.includes(f)
  const waiting = apps?.filter((a) => a.signIn).length ?? 0
  const made = useMemo(() => artifacts.filter((a) => a.view), [artifacts])
  const projects = made.filter((a) => a.files)

  const body = (
    <aside aria-label="Overview" className={`flex h-full flex-col bg-paper-2 ${sheet ? "drawer-right w-[min(320px,88vw)]" : "vt-panel relative w-[clamp(220px,var(--w-overview,288px),min(480px,45%))] shrink-0 border-l border-[var(--line)]"}`}>
      {!sheet && <Resizer name="overview" label="Overview width" side="left" min={220} onShut={onClose} />}
      <div className={TOP}>
        <h2 className="mr-auto pl-1.5 text-[14px] font-medium text-ink">Overview</h2>
        {sheet ? <Close small className="mr-1" onClick={onClose} /> : toggles}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-6 scroll-thin [&>section+section]:border-t [&>section]:border-[var(--line)]">
        <Section title="Answers with">
          <button type="button" className={PRESS} onClick={onModel} disabled={!onModel}>
            <Brain className="size-4 shrink-0" />
            <span className="truncate">{model}</span>
            <span className={`${VALUE} ${effort ? "!text-blue" : ""}`}>{effort ?? (thinking ? "Thinking" : "")}</span>
          </button>
          {has("search") && (
            <button type="button" className={PRESS} aria-pressed={extras.search} onClick={() => extras.onSearch(!extras.search)}>
              <Search className="size-4 shrink-0" />
              Web search
              <span className={`${VALUE} ${extras.search ? "!text-blue" : ""}`}>{extras.search ? "Every message" : has("tools") ? "When needed" : "Off"}</span>
            </button>
          )}
        </Section>

        {has("skills") && (
          <Section title="Skills" action="Add" onAction={extras.onSkills}>
            {extras.skills.map((s) => (
              <div key={s.id} className={ROW}>
                <Sparkles className="size-4 shrink-0 text-blue" />
                <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
                <Close small label={`Turn off ${s.name}`} className="!size-6" onClick={() => extras.onSkill(s)} />
              </div>
            ))}
          </Section>
        )}

        {has("apps") && (
          <Section title="Apps" action={waiting ? `${waiting} to sign in` : apps?.length ? undefined : "Connect"} arrow onAction={extras.onApps}>
            {apps?.map((a) => {
              const on = !a.signIn && !off.includes(a.id)
              return (
                <button key={a.id} type="button" role={a.signIn ? undefined : "switch"} aria-checked={a.signIn ? undefined : on} className={PRESS} onClick={() => (a.signIn ? extras.onApps() : toggle(a.id))}>
                  <span aria-hidden className={`mx-1 size-2 shrink-0 rounded-full ${a.signIn ? "bg-act" : on ? "bg-blue" : "bg-ink/25"}`} />
                  <span className="truncate">{a.name}</span>
                  <span className={`${VALUE} ${a.signIn ? "!text-act" : ""}`}>{a.signIn ? "Sign in" : on ? "On" : "Off"}</span>
                </button>
              )
            })}
          </Section>
        )}

        {has("files") && (
          <Section title="Files" action="Add" onFiles={extras.onAttach}>
            <Few of={[...files, ...extras.attached.flatMap((a) => a.files ?? [])]} each={(f, i) => (
              <div key={i} className={ROW}>
                {f.kind === "image" ? <ImageIcon className="size-4 shrink-0" /> : <FileText className="size-4 shrink-0" />}
                <span className="truncate" title={f.name}>{f.name}</span>
              </div>
            )} />
          </Section>
        )}

        {given.length + made.length + media.length > 0 && (
          <Section title="Outputs">
            {given.map((f) => {
              const Icon = fileIcon(f.name)
              const inside = <><Icon className="size-4 shrink-0" /> <span className="truncate">{f.name}</span></>
              return lookOf(f.name) ? (
                <button key={f.id} type="button" className={PRESS} title={f.name} onClick={() => onOpen(`file.${f.id}`)}>{inside}</button>
              ) : (
                <a key={f.id} href={`${f.url}?download=1`} download={f.name} className={PRESS} title={f.name}>{inside}<Download className="ml-auto size-3.5 shrink-0 text-[var(--faint)]" /></a>
              )
            })}
            <Few of={[...made].reverse()} each={(a) => {
              const Icon = VIEW_ICON[a.view!]
              return (
                <button key={a.id} type="button" className={PRESS} title={a.title} onClick={() => onOpen(a.id)}>
                  {a.complete ? <Icon className="size-4 shrink-0" /> : <Loader2 className="size-4 shrink-0 animate-spin text-blue" />}
                  <span className="truncate">{a.title}</span>
                </button>
              )
            }} />
            {media.length > 0 && (
              <div className="grid grid-cols-4 gap-1.5 px-2 py-1.5">
                {media.map((m) => <Thumb key={m.id} asset={m} onView={onView} />)}
              </div>
            )}
          </Section>
        )}

        {projects.map((p) => <Project key={p.id} project={p} edits={edits} run={runs[p.id]} onOpen={onOpen} />)}

        {sources.length > 0 && (
          <Section title="Sources">
            <Few of={sources} each={(s) => (
              <button key={s.url} type="button" className={PRESS} title={s.url} onClick={() => onSource(s.url)}>
                <Globe className="size-4 shrink-0" />
                <span className="truncate">{s.title}</span>
              </button>
            )} />
          </Section>
        )}
      </div>
    </aside>
  )
  if (!sheet) return body
  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[82] flex justify-end bg-black/60" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {body}
    </div>
  )
}

function Section({ title, action, arrow, onAction, onFiles, children }: { title: string; action?: string; /** its title opens the rest */ arrow?: boolean; onAction?: () => void; onFiles?: (files: File[]) => void; children?: React.ReactNode }) {
  const look = "shrink-0 rounded-md px-2 py-1 text-[13px] text-blue transition-colors hover:bg-blue/15"
  return (
    <section aria-label={title} className="py-2.5">
      <div className="flex h-8 items-center justify-between">
        {arrow ? (
          <button type="button" onClick={onAction} className="group/head flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-[var(--muted)] transition-colors hover:text-ink">
            {title} <ChevronRight className="size-3.5 transition-transform group-hover/head:translate-x-0.5" />
          </button>
        ) : (
          <h3 className="px-2 text-[13px] text-[var(--muted)]">{title}</h3>
        )}
        {action && onFiles ? (
          <label className={`${look} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-blue`}>
            {action}
            <input
              type="file"
              multiple
              className="sr-only"
              aria-label="Add files"
              onChange={(e) => {
                onFiles([...(e.target.files ?? [])])
                e.target.value = ""
              }}
            />
          </label>
        ) : action ? (
          <button type="button" className={look} onClick={onAction} aria-label={`${title}: ${action}`}>{action}</button>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function Few<T>({ of, each }: { of: T[]; each: (x: T, i: number) => React.ReactNode }) {
  const [all, setAll] = useState(false)
  return (
    <>
      {(all ? of : of.slice(0, FEW)).map(each)}
      {of.length > FEW && !all && (
        <button type="button" className={`${PRESS} !text-[var(--faint)]`} onClick={() => setAll(true)}>
          Show all {of.length}
        </button>
      )}
    </>
  )
}

function Thumb({ asset, onView }: { asset: AssetRef & { prompt?: string }; onView: Props["onView"] }) {
  const url = useAssetUrl(asset)
  const name = asset.prompt || { image: "Picture", video: "Clip", audio: "Voiceover" }[asset.kind]
  return (
    <button type="button" onClick={() => onView(asset)} aria-label={`Open: ${name}`} title={name} className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-ink/[0.08] transition-[filter] hover:brightness-125">
      {asset.kind === "audio" ? (
        <AudioLines className="size-4" />
      ) : asset.kind === "video" ? (
        <>
          {url && <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />}
          <Clapperboard className="relative size-4 drop-shadow" />
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        url && <img src={url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      )}
    </button>
  )
}

/** An app built in this chat, as it is now. */
function Project({ project: p, edits, run, onOpen }: { project: Artifact; edits: Record<string, string>; run?: { state: RunState; error?: string }; onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState(false)
  const files = p.files!
  const now = (f: (typeof files)[number]) => edits[f.key] ?? f.code
  const lines = files.reduce((n, f) => n + now(f).trimEnd().split("\n").length, 0)
  const mine = files.filter((f) => edits[f.key] !== undefined)
  const download = async () => {
    setBusy(true)
    try {
      await save(p, "", "zip", () => undefined, { files: Object.fromEntries(files.map((f) => [f.path, now(f)])), path: files[0].path })
    } catch {
      useApp.getState().toast("That file couldn't be saved. Try again.", "error")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title={p.title}>
      <button type="button" className={PRESS} onClick={() => onOpen(`${p.id}/${(mine[0] ?? files.find((f) => f.path === p.last) ?? files[0]).path}`)}>
        <FileText className="size-4 shrink-0" /> {files.length} {files.length === 1 ? "file" : "files"}
        <span className={VALUE}>{lines.toLocaleString("en")} {lines === 1 ? "line" : "lines"}</span>
      </button>
      {mine.length > 0 && (
        <div className={ROW}>
          <span aria-hidden className="mx-1 size-2 shrink-0 rounded-full bg-act" /> Changed by you
          <span className={VALUE}>{mine.length}</span>
        </div>
      )}
      {run && run.state !== "run" && (
        <button type="button" className={PRESS} title={run.error} onClick={() => onOpen(p.id)}>
          {run.state === "ok" ? <CircleCheck className="size-4 shrink-0 text-blue" /> : <CircleAlert className="size-4 shrink-0 text-act" />}
          {run.state === "ok" ? "Runs" : "Stopped by an error"}
        </button>
      )}
      <button type="button" className={PRESS} disabled={busy || !p.complete} onClick={download}>
        {busy ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <Download className="size-4 shrink-0" />} Download
        <span className={VALUE}>.zip</span>
      </button>
    </Section>
  )
}

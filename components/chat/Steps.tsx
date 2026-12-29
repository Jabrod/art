"use client"

/**
 * The work behind a reply: one line that says what is happening now, which opens to the plan and every step with its
 * result; and the card that asks before something changes in a connected app.
 */
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Check, ChevronRight, Loader2, MessageSquare, X } from "lucide-react"
import type { Ask, PlanPart, Step } from "@/lib/store"
import { MARK, markPath } from "@/lib/mark"
import { summary } from "@/lib/turns"

export type LogTool = Step["tool"] | "think"
export interface LogStep extends Omit<Step, "tool"> {
  tool: LogTool
  /** opens what the step made */
  open?: () => void
}

const VERB: Record<LogTool, [now: string, done: string]> = {
  search: ["Searching", "Searched"],
  read: ["Reading", "Read"],
  image: ["Making a picture of", "Made a picture of"],
  app: ["Using", "Used"],
  file: ["Writing", "Wrote"],
  run: ["Running", "Ran"],
  get: ["Downloading", "Downloaded"],
  remember: ["Remembering", "Remembered"],
  forget: ["Forgetting", "Forgot"],
  chats: ["Looking in your chats for", "Looked in your chats for"],
  change: ["Changing", "Changed"],
  clip: ["Making a clip of", "Made a clip of"],
  voice: ["Recording", "Recorded"],
  find: ["Looking for", "Found"],
  session: ["Working on", "Finished"],
  think: ["Thinking", "Thought"],
}
const verb = (s: LogStep) => (VERB[s.tool] ?? VERB.app)[s.state === "run" ? 0 : 1]

function Dot({ state }: { state: Step["state"] }) {
  if (state === "run") return <Loader2 className="size-3.5 animate-spin text-blue" />
  if (state === "failed") return <X className="size-3.5 text-act" />
  return <Check className="size-3.5 text-blue" />
}

/** What was typed and what came back, or what was written to a file. */
function Terminal({ s }: { s: LogStep }) {
  const box = useRef<HTMLPreElement>(null)
  // the newest line stays in view while it runs
  useEffect(() => {
    if (box.current && s.state === "run") box.current.scrollTop = box.current.scrollHeight
  }, [s.out, s.state])
  return (
    <pre ref={box} tabIndex={0} aria-label={`${verb(s)} ${s.text}`} className="mb-2 ml-7 mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black p-3 font-mono text-[12.5px] leading-[1.6] text-ink/90 shadow-[inset_0_0_0_1px_var(--line)] scroll-thin">
      {s.tool === "run" && <span className="select-none text-act">$ </span>}
      {s.command}
      {s.out && <span className={`block pt-2 ${s.state === "failed" ? "text-ink/80" : "text-[var(--muted)]"}`}>{s.out}</span>}
    </pre>
  )
}

/** Every command of the chat, one after the other, as in a terminal. */
export function TerminalView({ steps }: { steps: LogStep[] }) {
  const box = useRef<HTMLDivElement>(null)
  const end = steps.at(-1)
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [steps.length, end?.out])
  return (
    <div ref={box} tabIndex={0} role="log" aria-label="Terminal" className="min-h-0 flex-1 overflow-auto bg-black p-4 font-mono text-[13px] leading-[1.65] scroll-thin">
      {steps.length ? (
        steps.map((s) => (
          <div key={s.id} className="whitespace-pre-wrap break-words pb-4 text-ink">
            <span className="select-none text-act">$ </span>
            {s.command}
            {s.out && <span className="block text-ink/70">{s.out}</span>}
            {s.state === "failed" && s.detail && <span className="block text-act">{s.detail}</span>}
          </div>
        ))
      ) : (
        <p className="text-[var(--muted)]">No commands yet</p>
      )}
    </div>
  )
}

/** How a file changed. */
function Lines({ added = 0, removed = 0 }: { added?: number; removed?: number }) {
  if (!added && !removed) return null
  return (
    <span className="shrink-0 tabular-nums" aria-label={`${added} new lines, ${removed} removed`}>
      {added > 0 && <span className="text-blue">+{added}</span>}
      {added > 0 && removed > 0 && " "}
      {removed > 0 && <span className="text-act">−{removed}</span>}
    </span>
  )
}

function Row({ s }: { s: LogStep }) {
  const [wants, setWants] = useState<boolean | null>(null)
  const inside = (
    <>
      <span className="grid size-4 shrink-0 place-items-center self-center">
        <Dot state={s.state} />
      </span>
      <span className="min-w-0 flex-1 truncate">
        {verb(s)} <span className="font-medium text-ink">{s.text}</span>
      </span>
      <Lines added={s.added} removed={s.removed} />
      {s.detail && s.added === undefined && <span className={`max-w-[45%] shrink-0 truncate ${s.state === "failed" ? "text-act" : "text-[var(--faint)]"}`}>{s.detail}</span>}
    </>
  )
  const look = "flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-left text-[13.5px] text-[var(--muted)]"
  if (s.command) {
    // a command shows its output while it runs
    const open = wants ?? (s.tool === "run" && s.state === "run")
    return (
      <>
        <button type="button" aria-expanded={open} onClick={() => setWants(!open)} className={`${look} transition-colors hover:bg-ink/[0.07]`}>
          {inside}
          <ChevronRight className={`size-3.5 shrink-0 self-center transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
        </button>
        {open && <Terminal s={s} />}
      </>
    )
  }
  if (s.steps || s.chat) {
    // a session shows what it does while it does it
    const open = wants ?? s.state === "run"
    return (
      <>
        <button type="button" aria-expanded={open} onClick={() => setWants(!open)} className={`${look} transition-colors hover:bg-ink/[0.07]`}>
          {inside}
          <ChevronRight className={`size-3.5 shrink-0 self-center transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
        </button>
        {open && (
          <div className="ml-3.5 border-l border-[var(--line-strong)] pl-3">
            {s.steps && (
              <ul>
                {s.steps.map((x) => (
                  <li key={x.id}>
                    <Row s={x} />
                  </li>
                ))}
              </ul>
            )}
            {s.chat && (
              <Link href={`/c/${s.chat}`} className="mb-1 ml-1.5 inline-flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-[13.5px] font-medium text-blue transition-colors hover:bg-ink/[0.07]">
                <MessageSquare className="size-3.5" /> Open this chat
              </Link>
            )}
          </div>
        )}
      </>
    )
  }
  if (s.url && !s.open)
    return (
      <a href={s.url} data-web target="_blank" rel="noreferrer noopener" className={`${look} transition-colors hover:bg-ink/[0.07]`}>
        {inside}
      </a>
    )
  if (s.open)
    return (
      <button type="button" onClick={s.open} className={`${look} transition-colors hover:bg-ink/[0.07]`}>
        {inside}
      </button>
    )
  return <div className={look}>{inside}</div>
}

const TURN_MS = 3600
/** The Jabrod mark, turning like the block it is while the assistant works. */
function Turning() {
  const path = useRef<SVGPathElement>(null)
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = requestAnimationFrame(function draw(now) {
      path.current?.setAttribute("d", markPath(((now % TURN_MS) / TURN_MS) * Math.PI * 2))
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <svg aria-hidden data-turning viewBox={`0 0 ${MARK.width} ${MARK.height}`} className="h-5 w-auto shrink-0 text-white" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinejoin="round" strokeLinecap="round">
      <path ref={path} d={markPath(0)} />
    </svg>
  )
}

export const lasted = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

/** The time since something began, once there is a second of it. */
function Clock({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = now - Date.parse(since)
  return ms >= 1000 ? <span className="shrink-0 tabular-nums text-[var(--faint)]">{lasted(ms)}</span> : null
}

export function Work({ steps, plan, live, since, writing, waiting }: { /** when the reply began */ since: string; steps: LogStep[]; plan?: PlanPart[]; /** the reply is still coming */ live: boolean; /** and has words in it */ writing: boolean; /** for a yes or no */ waiting: boolean }) {
  const [open, setOpen] = useState(false)
  const now = [...steps].reverse().find((s) => s.state === "run")
  const active = live && (Boolean(now) || !writing)
  const lines = (k: "added" | "removed") => steps.reduce((sum, s) => sum + (s[k] ?? 0), 0)
  if (!steps.length && !plan?.length)
    return active ? (
      <p className="flex h-8 items-center gap-2.5 text-[14.5px] text-[var(--muted)]">
        <Turning /> <span role="status">Thinking</span> <Clock since={since} />
      </p>
    ) : null
  const failed = steps.filter((s) => s.state === "failed").length
  const part = plan?.findIndex((p) => p.status === "in_progress") ?? -1
  const label = active ? (now ? `${verb(now)} ${now.text}` : "Thinking") : waiting ? "Waiting for your yes" : steps.length ? steps.length === 1 ? `${verb(steps[0])} ${steps[0].text}` : `${summary(steps)}${failed ? `, ${failed} failed` : ""}` : "Plan"
  return (
    <div className="mb-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="group/work -ml-1.5 flex h-8 max-w-full items-center gap-2 rounded-lg px-1.5 text-left text-[14.5px] text-[var(--muted)] transition-colors hover:bg-ink/[0.07] hover:text-ink">
        {active ? <Turning /> : waiting ? <span className="mx-1 size-2 shrink-0 rounded-full bg-act" /> : failed && failed === steps.length ? <X className="size-4 shrink-0 text-act" aria-label="Failed" /> : <Check className={`size-4 shrink-0 ${failed ? "text-act" : "text-blue"}`} />}
        <span role="status" className="truncate">{label}</span>
        {!active && !waiting && steps.length === 1 && failed > 0 && steps[0].detail && <span className="max-w-[45%] shrink-0 truncate text-act">{steps[0].detail}</span>}
        {active ? <Clock since={since} /> : <Lines added={lines("added")} removed={lines("removed")} />}
        <ChevronRight className={`size-4 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
      </button>
      {active && plan && part >= 0 && !open && (
        <p key={part} className="rise truncate pl-6 text-[13px] text-[var(--faint)]">
          {part + 1} of {plan.length}: {plan[part].title}
        </p>
      )}
      {open && (
        <div className="fade ml-2 mt-1.5 border-l border-[var(--line-strong)] pl-3">
          {plan && plan.length > 0 && (
            <ol className="mb-2 space-y-1 px-1.5 text-[13.5px]">
              {plan.map((p, i) => (
                <li key={i} className={`flex gap-2 ${p.status === "in_progress" ? "font-medium text-ink" : p.status === "done" ? "text-[var(--faint)]" : "text-[var(--muted)]"}`}>
                  <span className="grid size-5 shrink-0 place-items-center">{p.status === "done" ? <Check className="size-3.5 text-blue" aria-label="Done" /> : p.status === "in_progress" && live ? <Loader2 className="size-3.5 animate-spin text-blue" aria-label="Now" /> : <span className="tabular-nums">{i + 1}</span>}</span>
                  <span className={p.status === "skipped" ? "line-through" : ""}>{p.title}</span>
                </li>
              ))}
            </ol>
          )}
          <ul>
            {steps.map((s) => (
              <li key={s.id}>
                <Row s={s} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Shown under the words of a reply that goes on: the next step may take a while to write. */
export const Going = ({ since }: { since: string }) => (
  <p className="flex h-8 items-center gap-2.5 text-[14.5px] text-[var(--muted)]">
    <Turning /> <span>Working</span> <Clock since={since} />
  </p>
)

const label = (k: string) => {
  const s = k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase().trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const value = (v: unknown): string => (typeof v === "string" ? v : typeof v === "boolean" ? (v ? "Yes" : "No") : Array.isArray(v) && v.every((x) => typeof x !== "object") ? v.join(", ") : JSON.stringify(v, null, 1))
const OUTCOME = { waiting: "", done: "Done", no: "Not done", failed: "Failed" }

/** Every change one reply wants to make: allowed or refused together, or one by one. */
export function Asks({ asks, onAnswer }: { asks: Ask[]; onAnswer: (answers: { id: string; allow: boolean }[]) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const open = asks.filter((a) => a.state === "waiting")
  const many = asks.length > 1
  const answer = async (list: Ask[], allow: boolean) => {
    setBusy(true)
    try {
      await onAnswer(list.map((a) => ({ id: a.id, allow })))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Changes to allow" className="rise my-4 max-w-xl overflow-hidden rounded-2xl bg-paper-2 shadow-[inset_0_0_0_1px_var(--line-strong)]">
      <h3 className="px-4 pb-2.5 pt-3.5 text-[15px] font-semibold">{open.length ? (many ? `Allow ${open.length} ${open.length === 1 ? "change" : "changes"}?` : "Allow this change?") : many ? "Changes" : "Change"}</h3>
      <ul>
        {asks.map((a) => (
          <li key={a.id} className="border-t border-[var(--line)]">
            <details open={!many || undefined} className="group/ask">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-[14.5px] [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 shrink-0 text-[var(--faint)] transition-transform group-open/ask:rotate-90" />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-[var(--muted)]">{a.app}</span> <span className="font-medium">{a.tool}</span>
                </span>
                {a.state !== "waiting" ? (
                  <span className={`text-[13px] font-medium ${a.state === "done" ? "text-blue" : a.state === "failed" ? "text-act" : "text-[var(--muted)]"}`}>{OUTCOME[a.state]}</span>
                ) : (
                  many && (
                    <>
                      <button type="button" className="icon-btn" disabled={busy} aria-label={`Allow ${a.tool}`} title="Allow" onClick={(e) => (e.preventDefault(), answer([a], true))}>
                        <Check className="size-4 text-blue" />
                      </button>
                      <button type="button" className="icon-btn" disabled={busy} aria-label={`Refuse ${a.tool}`} title="Refuse" onClick={(e) => (e.preventDefault(), answer([a], false))}>
                        <X className="size-4" />
                      </button>
                    </>
                  )
                )}
              </summary>
              <dl className="max-h-64 space-y-2 overflow-y-auto px-4 pb-4 pl-10 text-[14px] leading-5 scroll-thin">
                {Object.entries(a.args)
                  .filter(([, v]) => v !== "" && v != null)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[12.5px] text-[var(--faint)]">{label(k)}</dt>
                      <dd className="whitespace-pre-wrap break-words text-ink">{value(v)}</dd>
                    </div>
                  ))}
                {a.state === "failed" && a.result && <p className="text-act">{a.result}</p>}
              </dl>
            </details>
          </li>
        ))}
      </ul>
      {open.length > 0 && (
        <div className="flex gap-2 border-t border-[var(--line)] p-3">
          <button type="button" className="btn-primary !h-9" disabled={busy} onClick={() => answer(open, true)}>
            {busy && <Loader2 className="size-4 animate-spin" />} {open.length > 1 ? "Allow all" : "Allow"}
          </button>
          <button type="button" className="btn-ghost !h-9" disabled={busy} onClick={() => answer(open, false)}>
            {open.length > 1 ? "Refuse all" : "Refuse"}
          </button>
        </div>
      )}
    </section>
  )
}

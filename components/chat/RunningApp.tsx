"use client"

/** An app the assistant runs on the chat's computer: a card with a live picture of it in the reply, and the app itself beside the chat. */
import { useEffect, useState } from "react"
import { ExternalLink, Loader2, RotateCw } from "lucide-react"
import type { AppRun } from "@/lib/store"
import { PILL, TOOLBAR } from "./PanelBar"
import { useWidth } from "./Pages"

/** It may do what any page may, but not move the studio's own page. */
const ALLOW = "allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
const PAGE = { w: 1280, h: 760 }
const host = (url: string) => new URL(url).host

/** Whether it is on, as time goes by. `current`: no other app took its place. */
export function useOn(app: AppRun, current: boolean) {
  const [now, setNow] = useState(() => Date.now())
  const until = Date.parse(app.until)
  const on = current && until > now
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setNow(Date.now()), Math.min(until - now + 50, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [on, until, now])
  return on
}

interface Props {
  app: AppRun
  current: boolean
  starting: boolean
  onStart: () => void
}
const Start = ({ starting, onStart }: Pick<Props, "starting" | "onStart">) => (
  <button type="button" className="btn-primary !h-9" disabled={starting} onClick={onStart}>
    {starting && <Loader2 className="size-4 animate-spin" />} {starting ? "Starting" : "Start"}
  </button>
)

/** The app, small, as it is now. */
function Picture({ app }: { app: AppRun }) {
  const [box, width] = useWidth<HTMLDivElement>()
  return (
    <div ref={box} className="relative overflow-hidden rounded-t-2xl bg-white" style={{ aspectRatio: `${PAGE.w} / ${PAGE.h}` }}>
      {width > 0 && <iframe key={app.url} src={app.url} title={`${app.name}, small`} sandbox={ALLOW} tabIndex={-1} aria-hidden loading="lazy" className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: PAGE.w, height: PAGE.h, transform: `scale(${width / PAGE.w})` }} />}
    </div>
  )
}

export function AppCard({ app, current, starting, onStart, onOpen }: Props & { onOpen: () => void }) {
  const on = useOn(app, current)
  return (
    <section aria-label={app.name} className="my-4 max-w-xl overflow-hidden rounded-2xl bg-paper-2 shadow-[inset_0_0_0_1px_var(--line-strong)]">
      {on && <Picture app={app} />}
      <div className="flex items-center gap-3 p-3 pl-4">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-ink">{app.name}</span>
          <span className="block truncate text-[13px] text-[var(--muted)]">{on ? "Running" : "Stopped"}</span>
        </span>
        {on ? <button type="button" className="btn-ghost !h-9" onClick={onOpen}>Open</button> : <Start starting={starting} onStart={onStart} />}
      </div>
    </section>
  )
}

export function AppView({ app, current, starting, onStart }: Props) {
  const on = useOn(app, current)
  const [run, setRun] = useState(0)
  return (
    <>
      <div className={TOOLBAR}>
        <button type="button" className="icon-btn shrink-0" disabled={!on} onClick={() => setRun((n) => n + 1)} aria-label="Reload" title="Reload"><RotateCw className="size-4" /></button>
        <div className={`${PILL} justify-center px-3`}><span className="truncate" title={host(app.url)}>{host(app.url)}</span></div>
        {on && <a href={app.url} target="_blank" rel="noreferrer noopener" className="icon-btn shrink-0" aria-label="Open in a new tab" title="Open in a new tab"><ExternalLink className="size-4" /></a>}
      </div>
      {on ? (
        <iframe key={`${app.url} ${run}`} src={app.url} title={app.name} sandbox={ALLOW} className="min-h-0 w-full flex-1 border-0 bg-white" />
      ) : (
        <div className="grid min-h-0 flex-1 place-content-center justify-items-center gap-4 p-6 text-[15px]">
          {app.name} has stopped.
          <Start starting={starting} onStart={onStart} />
        </div>
      )}
    </>
  )
}

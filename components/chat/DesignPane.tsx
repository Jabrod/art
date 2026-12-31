"use client"

/** The Canva design a chat works on, in the browser beside it: it is drawn again after every change. */
import { ArrowLeft, ArrowRight, ExternalLink, Loader2, RotateCw } from "lucide-react"
import type { DesignNow } from "@/lib/design-now"
import { logoOf } from "@/lib/apps"
import { pub } from "@/lib/app-state"
import { PILL, TOOLBAR } from "./PanelBar"

export function DesignPane({ design }: { design: DesignNow }) {
  const { now, version, loading, error, load, back, forward } = design
  const id = version?.id ?? now?.id
  const doing = now?.doing
  const what = doing ? doing.detail || doing.text.replace(/^Canva: /, "") : version?.what
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={TOOLBAR}>
        <button type="button" className="icon-btn" disabled={!back} onClick={back} aria-label="Version before" title="Version before"><ArrowLeft className="size-4" /></button>
        <button type="button" className="icon-btn" disabled={!forward} onClick={forward} aria-label="Version after" title="Version after"><ArrowRight className="size-4" /></button>
        <button type="button" className="icon-btn" disabled={!id || loading} onClick={() => load(version?.page)} aria-label="Reload" title="Reload">{loading ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}</button>
        <div className={`${PILL} justify-center gap-2 px-9`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pub(logoOf("https://www.canva.com")!)} alt="" className="size-4 shrink-0 rounded" />
          <span className="min-w-0 truncate">canva.com{id && <span className="text-[var(--faint)]">/design/{id}</span>}</span>
          {id && <a className="icon-btn absolute right-0.5 !size-7" href={`https://www.canva.com/design/${id}/edit`} target="_blank" rel="noreferrer noopener" aria-label="Open in Canva" title="Open in Canva"><ExternalLink className="size-3.5" /></a>}
        </div>
        {version && <span className={`mr-1 shrink-0 text-[13px] font-medium ${version.draft ? "text-act" : "text-[var(--muted)]"}`}>{version.draft ? "Not saved" : "Saved"}</span>}
      </div>
      <div className="relative grid min-h-0 flex-1 place-items-center overflow-hidden bg-black p-5">
        {version ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={version.image.length + version.key + version.page} src={version.image} alt={version.title || "The design"} className={`fade max-h-full min-h-0 max-w-full rounded-md object-contain shadow-[var(--lift)] ${doing ? "opacity-70 transition-opacity duration-500" : ""}`} />
        ) : error ? (
          <div role="alert" className="grid justify-items-center gap-4 text-center text-[15px]">
            {error}
            <button type="button" className="btn-ghost" onClick={() => load()}>Try again</button>
          </div>
        ) : (
          <div className="generating h-[70%] max-h-[520px] rounded-xl" style={{ aspectRatio: "4 / 5" }} role="status" aria-label="Canva is making the design" />
        )}
      </div>
      {(what || (version && version.pages > 1)) && (
        <div className="flex h-11 shrink-0 items-center gap-2.5 border-t border-[var(--line)] px-4 text-[13.5px]" aria-live="polite">
          {doing && <Loader2 className="size-3.5 shrink-0 animate-spin text-blue" />}
          <span className="min-w-0 flex-1 truncate text-ink/85" title={what}>{what}</span>
          {version && version.pages > 1 && (
            <span className="flex shrink-0 items-center gap-0.5 tabular-nums text-[var(--muted)]">
              <button type="button" className="icon-btn !size-7" disabled={version.page < 2 || loading} onClick={() => load(version.page - 1)} aria-label="Page before"><ArrowLeft className="size-3.5" /></button>
              {version.page} / {version.pages}
              <button type="button" className="icon-btn !size-7" disabled={version.page >= version.pages || loading} onClick={() => load(version.page + 1)} aria-label="Page after"><ArrowRight className="size-3.5" /></button>
            </span>
          )}
        </div>
      )}
    </div>
  )
}

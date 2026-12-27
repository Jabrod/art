"use client"

/**
 * The Image, Video and Voice pages: the composer on one kind, and everything you've made of that
 * kind below, newest first. Video jobs keep running if you leave; they're remembered in this
 * browser and picked up again when you come back.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import type { MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { assetsKey, firstAssets, useKept } from "@/lib/kept"
import { KIND } from "@/lib/kinds"
import { ArtError, store, type LibraryAsset } from "@/lib/store"
import { buildRequest, Composer } from "@/components/chat/Composer"
import { Empty } from "@/components/ui/KindArt"
import { Stage } from "./Stage"
import { Lightbox, MediaCard, type CardAsset } from "./MediaCard"

const JOBS_KEY = "jabrod-art:video-jobs"
interface PendingJob {
  job: string
  prompt: string
  aspect: string
  at: number
}
const readJobs = (): PendingJob[] => {
  try {
    return JSON.parse(localStorage.getItem(JOBS_KEY) ?? "[]")
  } catch {
    return []
  }
}
const writeJobs = (jobs: PendingJob[]) => {
  try {
    localStorage.setItem(JOBS_KEY, JSON.stringify(jobs))
  } catch {}
}

export function StudioPage({ kind }: { kind: MediaKind }) {
  const params = useSearchParams()
  const models = useApp((s) => s.models)
  const { toast, setCredits, loadMe } = useApp.getState()
  const [opened] = useState(() => new Date().toISOString())
  const [prompt, setPrompt] = useState(params.get("prompt") ?? "")
  const [assets, setAssets] = useKept<LibraryAsset[]>(assetsKey(kind), () => store.listAssets(kind), () => setAssets((cur) => cur ?? []), firstAssets(kind))
  const [pending, setPending] = useState<{ id: string; aspect: string }[]>([])
  const [jobs, setJobs] = useState<PendingJob[]>([])
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<CardAsset | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Video jobs: resume the ones started earlier, poll every 5 s.
  useEffect(() => {
    if (kind === "video") setJobs(readJobs().filter((j) => Date.now() - j.at < 2 * 3600 * 1000))
  }, [kind])
  useEffect(() => {
    if (kind !== "video" || jobs.length === 0) return
    let live = true
    const tick = async () => {
      for (const j of jobs) {
        try {
          const s = await store.videoStatus(j.job, null, j.prompt)
          if (!live) return
          if (s.status === "pending") continue
          setJobs((cur) => {
            const next = cur.filter((x) => x.job !== j.job)
            writeJobs(next)
            return next
          })
          if (s.status === "done") {
            setAssets((cur) => [{ ...s.asset, source: "generated", prompt: j.prompt, createdAt: new Date().toISOString() }, ...(cur ?? [])])
            toast("Your clip is ready.", "ok")
          } else {
            toast(s.error, "error")
            loadMe()
          }
        } catch {
          // try again next tick
        }
      }
    }
    const t = setInterval(tick, 5000)
    tick()
    return () => {
      live = false
      clearInterval(t)
    }
  }, [kind, jobs, toast, loadMe, setAssets])

  async function generate() {
    const text = prompt.trim()
    const built = buildRequest(kind, models, text)
    if (!text || busy || !built) return
    const { request, aspect = "1:1" } = built
    setBusy(true)
    const count = request.kind === "image" ? (request.req.count ?? 1) : request.kind === "audio" ? 1 : 0
    const tempIds = Array.from({ length: count }, (_, i) => `p-${Date.now()}-${i}`)
    setPending((p) => [...tempIds.map((id) => ({ id, aspect })), ...p])
    const now = () => new Date().toISOString()
    try {
      if (request.kind === "image") {
        const r = await store.generateImage(request.req)
        setAssets((cur) => [...r.assets.map((a) => ({ ...a, source: "generated" as const, prompt: text, createdAt: now() })), ...(cur ?? [])])
        setCredits(r.credits)
      } else if (request.kind === "audio") {
        const r = await store.generateSpeech(request.req)
        setAssets((cur) => [{ ...r.asset, source: "generated", prompt: text, createdAt: now() }, ...(cur ?? [])])
        setCredits(r.credits)
      } else {
        const r = await store.startVideo(request.req)
        const job = { job: r.job, prompt: text, aspect, at: Date.now() }
        setJobs((cur) => {
          const next = [job, ...cur]
          writeJobs(next)
          return next
        })
        setCredits(r.credits)
      }
    } catch (e) {
      toast(e instanceof ArtError || e instanceof Error ? e.message : "That didn't work. Try again.", "error")
      if (e instanceof ArtError && (e.code === "insufficient_credits" || e.code === "pro_required")) {
        loadMe()
        useApp.getState().openPlans(e.message)
      }
    } finally {
      setPending((p) => p.filter((x) => !tempIds.includes(x.id)))
      setBusy(false)
    }
  }

  const reuse = useCallback((p: string) => {
    setPrompt(p)
    inputRef.current?.focus()
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [])

  const ratioOf = (a: string) => a.replace(":", " / ")

  return (
    <div className="relative h-full overflow-y-auto overflow-x-hidden scroll-thin" data-kind={kind}>
      <Stage kind={kind} plain className="h-[min(64vh,560px)]" />
      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-[clamp(96px,20vh,200px)] sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h1 data-snow="title" className="font-display pb-6 text-5xl sm:text-6xl">{KIND[kind].title}</h1>
          <Composer kind={kind} value={prompt} onChange={setPrompt} onSubmit={generate} busy={busy} ideas inputRef={inputRef} />
        </div>
        {assets?.length === 0 && pending.length === 0 && jobs.length === 0 ? (
          <div className="relative z-[2] mt-8">
            <Empty kind={kind} title={`No ${KIND[kind].plural} yet`} />
          </div>
        ) : (
          <div className={`relative z-[2] mt-12 ${kind === "audio" ? "grid gap-3 md:grid-cols-2" : "columns-2 gap-3 md:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid"}`}>
            {jobs.map((j) => (
              <div key={j.job} role="status" className="generating flex flex-col justify-end rounded-2xl p-3" style={{ aspectRatio: ratioOf(j.aspect) }}>
                <p className="line-clamp-3 text-[13px] font-medium leading-5 text-ink">{j.prompt}</p>
              </div>
            ))}
            {pending.map((p) => (
              <div key={p.id} role="status" className="generating rounded-2xl" style={kind === "audio" ? { height: 120 } : { aspectRatio: ratioOf(p.aspect) }} aria-label="Making it" />
            ))}
            {assets?.map((a) => <MediaCard key={a.id} asset={a} onOpen={() => setView(a)} onReuse={reuse} develop={a.createdAt > opened} />)}
          </div>
        )}
        {assets === null && (
          <Waiting />
        )}
      </div>
      <Lightbox asset={view} onClose={() => setView(null)} />
    </div>
  )
}

/** Frames in the shape of what's coming, while a list loads for the first time. */
export function Waiting() {
  return (
    <div className="relative z-[2] mt-8 columns-2 gap-3 md:columns-3 [&>*]:mb-3" role="status" aria-label="Loading">
      {["1/1", "3/4", "16/9", "4/3", "1/1", "16/9"].map((r, i) => (
        <div key={i} className="skeleton rounded-2xl" style={{ aspectRatio: r }} />
      ))}
    </div>
  )
}

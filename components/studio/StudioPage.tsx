"use client"

/**
 * The Image, Video and Voice pages: the composer on one kind, and everything you've made of that
 * kind below, newest first. Video jobs keep running if you leave; they're remembered in this
 * browser and picked up again when you come back.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { RotateCcw } from "lucide-react"
import type { MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { assetsKey, firstAssets, useKept } from "@/lib/kept"
import { promptOf, subjectOf, type Design } from "@/lib/designs"
import { asMessage, handOver } from "@/lib/handoff"
import { KIND } from "@/lib/kinds"
import { after, change, useNews } from "@/lib/library"
import { useMaker } from "@/lib/maker"
import { useMaterials } from "@/lib/materials"
import { ratioOf } from "@/lib/picture"
import { ArtError, store, type LibraryAsset } from "@/lib/store"
import { plain } from "@/lib/places"
import { useViewer } from "@/lib/viewer"
import { again, complain, dismissWork, useWorking, work, type Work } from "@/lib/working"
import { buildRequest, Composer } from "@/components/chat/Composer"
import { Close } from "@/components/ui/Close"
import { Empty } from "@/components/ui/KindArt"
import { Designs } from "./Designs"
import { Rows, share, Tile, Waiting } from "./Gallery"
import { Stage } from "./Stage"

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
  const managed = useApp((s) => s.models?.features?.includes("library")) ?? false
  const { toast, setCredits, loadMe } = useApp.getState()
  const [opened] = useState(() => new Date().toISOString())
  const [prompt, setPrompt] = useState(params.get("prompt") ?? "")
  const [assets, setAssets] = useKept<LibraryAsset[]>(assetsKey(kind), () => store.listAssets(kind), () => setAssets((cur) => cur ?? []), firstAssets(kind))
  const all = useWorking((s) => s.list)
  const pending = useMemo(() => all.filter((w) => w.kind === kind), [all, kind])
  const [jobs, setJobs] = useState<PendingJob[]>([])
  const [busy, setBusy] = useState(false)
  useNews((n) => setAssets((cur) => cur && after(cur, n, (a) => a.kind === kind && !a.deletedAt)))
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
        } catch (e) {
          // a job the server no longer knows never ends; anything else is tried again next tick
          if (!(e instanceof ArtError && e.code === "invalid_job")) continue
          setJobs((cur) => {
            const next = cur.filter((x) => x.job !== j.job)
            writeJobs(next)
            return next
          })
          toast(e.message, "error")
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
    if (kind !== "audio" && useMaker.getState().s.assistant && models?.features?.includes("agent")) {
      handOver(asMessage(text, built))
      return router.push("/")
    }
    const { request, aspect = "1:1" } = built
    if (request.kind !== "video") {
      // several can be made at once; the page is ready for the next one straight away
      const ratio = ratioOf(aspect)
      if (request.kind === "image") void work({ kind, prompt: request.req.prompt, ratio, count: request.req.count ?? 1, run: () => store.generateImage(request.req) })
      else
        void work({
          kind,
          prompt: text,
          ratio: 1.7,
          count: 1,
          run: async () => {
            const r = await store.generateSpeech(request.req)
            return { assets: [r.asset], credits: r.credits }
          },
        })
      return
    }
    setBusy(true)
    try {
      const r = await store.startVideo(request.req)
      const job = { job: r.job, prompt: text, aspect, at: Date.now() }
      setJobs((cur) => {
        const next = [job, ...cur]
        writeJobs(next)
        return next
      })
      setCredits(r.credits)
    } catch (e) {
      complain(e)
    } finally {
      setBusy(false)
    }
  }

  // a card's prompt, its subject selected so typing replaces it
  const router = useRouter()
  const [design, setDesign] = useState<Design>()
  const [front, setFront] = useState<string>()
  const refs = useMaterials((s) => s.refs.length)
  const given = kind === "image" ? refs : 0
  const pick = (d: Design) => {
    if (d.film && kind === "image") return router.push(`/video?prompt=${encodeURIComponent(promptOf(d))}`)
    const { s, set: tune } = useMaker.getState()
    // the last card's place goes with it; one the person chose stays
    if (d.place) tune({ place: d.place })
    else if (kind === "image") tune({ ...(design?.place && design.place === s.place && { place: "" }), ...(d.shape && !refs && { imageAspect: d.shape }) })
    setDesign(d)
    setPrompt(promptOf(d, given))
    const end = subjectOf(d, given).length
    requestAnimationFrame(() => {
      const box = inputRef.current
      box?.focus({ preventScroll: true })
      box?.setSelectionRange(0, end)
    })
  }
  // an image added after the card was picked is the one to redraw
  useEffect(() => {
    if (design) setPrompt((p) => (p === promptOf(design, given ? 0 : 1) ? promptOf(design, given) : p))
  }, [design, given])

  const reuse = useCallback((a: LibraryAsset) => {
    setPrompt(plain(a.prompt))
    inputRef.current?.focus()
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [])
  const open = useViewer((s) => s.open)
  const onOpen = useCallback((a: LibraryAsset) => open(a, assets ?? []), [open, assets])
  const onFavourite = useCallback((a: LibraryAsset) => void change([a], { favourite: !a.favourite }), [])

  const cards = kind !== "audio"

  return (
    <div className="relative h-full overflow-y-auto overflow-x-hidden scroll-thin" data-kind={kind}>
      <Stage kind={kind} low wash={cards ? front : undefined} className={cards ? "h-[min(92vh,820px)]" : "h-[min(64vh,560px)]"} />
      {cards && (
        <div className="relative mx-auto max-w-[1500px] pb-5 pt-5">
          <h1 className="sr-only">{KIND[kind].title}</h1>
          <Designs only={kind === "video" ? "Animate" : undefined} picked={design && prompt.endsWith(`, ${design.look}.`) ? design.id : undefined} onPick={pick} onFront={setFront} />
        </div>
      )}
      <div className={`relative mx-auto max-w-[1500px] px-4 pb-20 sm:px-8 ${cards ? "" : "pt-[clamp(72px,15vh,160px)]"}`}>
        <div className="mx-auto max-w-3xl">
          {!cards && <h1 data-snow="title" className="font-display pb-6 text-5xl sm:text-6xl">{KIND[kind].title}</h1>}
          <Composer kind={kind} value={prompt} onChange={setPrompt} onSubmit={generate} busy={busy} ideas inputRef={inputRef} />
        </div>
        <div className="relative z-[2] mt-12">
          {assets?.length === 0 && pending.length === 0 && jobs.length === 0 ? (
            <Empty kind={kind} title={`No ${KIND[kind].plural} yet`} />
          ) : (
            <Rows>
              {jobs.map((j) => (
                <Making key={j.job} prompt={j.prompt} ratio={ratioOf(j.aspect)} />
              ))}
              {pending.map((w) => (w.error ? <Failed key={w.id} work={w} /> : Array.from({ length: w.count }, (_, i) => <Making key={`${w.id}-${i}`} prompt={plain(w.prompt)} ratio={w.ratio} />)))}
              {assets?.map((a) => <Tile key={a.id} asset={a} onOpen={onOpen} onReuse={reuse} onFavourite={managed ? onFavourite : undefined} develop={a.createdAt > opened} />)}
            </Rows>
          )}
          {assets === null && <Waiting />}
        </div>
      </div>
    </div>
  )
}

function Making({ prompt, ratio }: { prompt: string; ratio: number }) {
  return (
    <div role="status" aria-label="Making it" className="generating pop flex flex-col justify-end rounded-2xl p-3" style={share(ratio)}>
      <p className="line-clamp-3 text-[13px] font-medium leading-5 text-ink">{prompt}</p>
    </div>
  )
}

function Failed({ work: w }: { work: Work }) {
  return (
    <div role="alert" className="relative flex flex-col justify-end gap-2 overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-paper-2 p-3" style={share(Math.max(1.2, w.ratio))}>
      <Close small label="Dismiss" className="!absolute right-2 top-2" onClick={() => dismissWork(w.id)} />
      <p className="line-clamp-4 pr-8 text-[13px] leading-5 text-ink/90">{w.error}</p>
      <button type="button" className="btn-ghost w-fit" onClick={() => void again(w)}>
        <RotateCcw className="size-3.5" /> Try again
      </button>
    </div>
  )
}

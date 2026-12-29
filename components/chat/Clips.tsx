"use client"

/** Clips a reply started that take longer than the reply: shown as being made, then as the clip itself. */
import { useEffect, useRef } from "react"
import { Loader2 } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { asLibrary, tell } from "@/lib/library"
import { ArtError, store, type ChatMessage, type ComingClip } from "@/lib/store"

const EVERY = 5000

/** Looks after every clip of the chat that is still coming, also after a reload. */
export function useClips(messages: ChatMessage[], put: React.Dispatch<React.SetStateAction<ChatMessage[]>>, boardId: string | null | undefined, streaming: boolean) {
  const coming = messages.flatMap((m) => m.clips ?? []).filter((c) => !c.error)
  const key = coming.map((c) => c.id).join(" ")
  const now = useRef(coming)
  now.current = coming
  useEffect(() => {
    if (!key || streaming) return
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const change = (id: string, f: (m: ChatMessage) => ChatMessage) => put((all) => all.map((m) => (m.clips?.some((c) => c.id === id) ? f(m) : m)))
    const look = async (c: ComingClip) => {
      try {
        const s = await store.videoStatus(c.job, boardId ?? null, c.prompt)
        if (s.status === "pending") return
        if (s.status === "done") {
          const asset = asLibrary({ ...s.asset, source: "generated", prompt: c.prompt })
          change(c.id, (m) => ({ ...m, clips: m.clips!.filter((x) => x.id !== c.id), assets: [...(m.assets ?? []).filter((a) => a.id !== asset.id), asset] }))
          tell({ added: [asset] })
        } else change(c.id, (m) => ({ ...m, clips: m.clips!.map((x) => (x.id === c.id ? { ...x, error: s.error } : x)) }))
        useApp.getState().loadMe()
      } catch (e) {
        // a job the server no longer knows never ends; anything else is tried again
        if (e instanceof ArtError && e.code === "invalid_job") change(c.id, (m) => ({ ...m, clips: m.clips!.map((x) => (x.id === c.id ? { ...x, error: e.message } : x)) }))
      }
    }
    const round = async () => {
      if (!document.hidden) await Promise.all(now.current.map(look))
      if (live) timer = setTimeout(round, EVERY)
    }
    void round()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [key, streaming, boardId, put])
}

export function ClipComing({ clip }: { clip: ComingClip }) {
  if (clip.error)
    return (
      <p role="alert" className="my-3 max-w-xl rounded-2xl border border-[var(--line-strong)] bg-paper-2 px-4 py-3 text-[14px] leading-6 text-ink">
        {clip.error}
      </p>
    )
  return (
    <div role="status" aria-label={`Making a clip: ${clip.prompt}`} className="generating my-3 grid h-64 max-w-full place-items-center rounded-2xl" style={{ aspectRatio: (clip.aspect ?? "16:9").replace(":", " / ") }}>
      <Loader2 className="size-5 animate-spin text-ink/80" />
    </div>
  )
}

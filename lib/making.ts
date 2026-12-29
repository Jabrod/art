"use client"

/**
 * Media made inside a chat. The API's chats hold text only, so each request and its result is kept
 * in this browser, by chat, and shown in the conversation by time. The files themselves are in the
 * person's Library on the server either way. Work carries on when the person moves to another page:
 * it runs here, not in the view.
 */
import { create } from "zustand"
import type { AssetRef, MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { ArtError, store, type ImageRequest, type SpeechRequest, type VideoRequest } from "@/lib/store"

export type MakeRequest =
  | { kind: "image"; req: ImageRequest }
  | { kind: "video"; req: VideoRequest }
  | { kind: "audio"; req: SpeechRequest }

export interface Making {
  id: string
  kind: MediaKind
  prompt: string
  /** the model's name as shown */
  model: string
  aspect?: string
  count: number
  status: "working" | "done" | "error"
  error?: string
  assets: AssetRef[]
  /** a running video job */
  job?: string
  request: MakeRequest
  /** done beside the chat, with a tool */
  edit?: true
  createdAt: string
}

const key = (chatId: string) => `jabrod-art:made:${chatId}`
const INDEX = "jabrod-art:made-jobs"
const JOB_LIFE = 2 * 3600 * 1000
const INTERRUPTED = "This was interrupted. Anything that finished is in your Library."

/** A saved list as it should look now: a request with no job died with its page. */
export function revive(list: Making[], running: Set<string>, now = Date.now()): Making[] {
  return list.map((m) => {
    if (m.status !== "working" || running.has(m.id)) return m
    if (!m.job || now - new Date(m.createdAt).getTime() > JOB_LIFE) return { ...m, status: "error", error: INTERRUPTED, job: undefined }
    return m
  })
}

const read = <T,>(k: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? fallback
  } catch {
    return fallback
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {}
}

const running = new Set<string>()

interface MakingState {
  chats: Record<string, Making[]>
  open(chatId: string): void
  forget(chatId: string): void
  patch(chatId: string, id: string, change: Partial<Making>): void
}

export const useMaking = create<MakingState>((set, get) => ({
  chats: {},
  open: (chatId) => {
    if (get().chats[chatId]) return
    set({ chats: { ...get().chats, [chatId]: revive(read<Making[]>(key(chatId), []), running) } })
  },
  forget: (chatId) => {
    const { [chatId]: _, ...rest } = get().chats
    set({ chats: rest })
    try {
      localStorage.removeItem(key(chatId))
    } catch {}
  },
  patch: (chatId, id, change) => {
    const list = (get().chats[chatId] ?? []).map((m) => (m.id === id ? { ...m, ...change } : m))
    set({ chats: { ...get().chats, [chatId]: list } })
    write(key(chatId), list)
  },
}))

// The studio open in another tab may be the one that saw a clip finish.
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    const chatId = e.key?.startsWith(key("")) ? e.key.slice(key("").length) : ""
    const { chats } = useMaking.getState()
    if (!chatId || !chats[chatId] || !e.newValue) return
    useMaking.setState({ chats: { ...chats, [chatId]: read<Making[]>(key(chatId), chats[chatId]) } })
  })

function fail(chatId: string, id: string, e: unknown) {
  const message = e instanceof Error ? e.message : "That didn't work. Try again."
  useMaking.getState().patch(chatId, id, { status: "error", error: message, job: undefined })
  if (e instanceof ArtError && (e.code === "insufficient_credits" || e.code === "limit_reached" || e.code === "pro_required")) {
    useApp.getState().loadMe()
    useApp.getState().openPlans(message)
  }
}

async function run(chatId: string, m: Making) {
  const { patch } = useMaking.getState()
  running.add(m.id)
  try {
    if (m.request.kind === "image") {
      const r = await store.generateImage(m.request.req)
      patch(chatId, m.id, { status: "done", assets: r.assets })
      useApp.getState().setCredits(r.credits)
    } else if (m.request.kind === "audio") {
      const r = await store.generateSpeech(m.request.req)
      patch(chatId, m.id, { status: "done", assets: [r.asset] })
      useApp.getState().setCredits(r.credits)
    } else {
      const r = await store.startVideo(m.request.req)
      patch(chatId, m.id, { job: r.job })
      write(INDEX, [...new Set([...read<string[]>(INDEX, []), chatId])])
      useApp.getState().setCredits(r.credits)
    }
  } catch (e) {
    fail(chatId, m.id, e)
  } finally {
    running.delete(m.id)
  }
}

/** Starts a request in a chat. */
export function make(chatId: string, request: MakeRequest, about: { model: string; aspect?: string }) {
  const s = useMaking.getState()
  s.open(chatId)
  const m: Making = {
    id: `make-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: request.kind,
    prompt: request.kind === "audio" ? request.req.text : request.req.prompt,
    model: about.model,
    aspect: about.aspect,
    count: request.kind === "image" ? (request.req.count ?? 1) : 1,
    status: "working",
    assets: [],
    request,
    createdAt: new Date().toISOString(),
  }
  const list = [...(useMaking.getState().chats[chatId] ?? []), m]
  useMaking.setState((st) => ({ chats: { ...st.chats, [chatId]: list } }))
  write(key(chatId), list)
  run(chatId, m)
}

/** An edit made beside the chat, kept in it like anything else made there. */
export function note(chatId: string, what: string, assets: AssetRef[]) {
  useMaking.getState().open(chatId)
  const m: Making = { id: `edit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind: "image", prompt: what, model: "", edit: true, count: assets.length, aspect: assets[0]?.width && assets[0].height ? `${assets[0].width}:${assets[0].height}` : undefined, status: "done", assets, request: { kind: "image", req: { prompt: what, model: "" } }, createdAt: new Date().toISOString() }
  const list = [...(useMaking.getState().chats[chatId] ?? []), m]
  useMaking.setState((st) => ({ chats: { ...st.chats, [chatId]: list } }))
  write(key(chatId), list)
}

/** Runs a failed request again, in place. */
export function retry(chatId: string, m: Making) {
  const next: Partial<Making> = { status: "working", error: undefined, job: undefined, createdAt: new Date().toISOString() }
  useMaking.getState().patch(chatId, m.id, next)
  run(chatId, { ...m, ...next } as Making)
}

let polling = false
/** One status check for every clip being made in any chat. Called every 5 s by the shell. */
export async function pollMaking() {
  if (polling) return
  const waiting = read<string[]>(INDEX, [])
  if (waiting.length === 0) return
  polling = true
  try {
    const still: string[] = []
    for (const chatId of waiting) {
      useMaking.getState().open(chatId)
      const jobs = (useMaking.getState().chats[chatId] ?? []).filter((m) => m.status === "working" && m.job)
      for (const m of jobs) {
        const boardId = m.request.kind === "video" ? (m.request.req.boardId ?? null) : null
        try {
          const s = await store.videoStatus(m.job!, boardId, m.prompt)
          if (s.status === "pending") {
            if (!still.includes(chatId)) still.push(chatId)
          } else if (s.status === "done") {
            useMaking.getState().patch(chatId, m.id, { status: "done", assets: [s.asset], job: undefined })
            useApp.getState().toast("Your video is ready.", "ok")
          } else {
            useMaking.getState().patch(chatId, m.id, { status: "error", error: s.error, job: undefined })
            useApp.getState().loadMe()
          }
        } catch (e) {
          // an unknown or expired job won't come back; anything else is checked again
          if (e instanceof ArtError && (e.status === 400 || e.status === 403)) fail(chatId, m.id, e)
          else if (!still.includes(chatId)) still.push(chatId)
        }
      }
    }
    // chats that started a clip while this ran stay on the list
    const added = read<string[]>(INDEX, []).filter((c) => !waiting.includes(c))
    write(INDEX, [...new Set([...still, ...added, ...waiting.filter((c) => (useMaking.getState().chats[c] ?? []).some((m) => m.status === "working" && m.job))])])
  } finally {
    polling = false
  }
}

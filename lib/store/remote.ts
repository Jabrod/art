/**
 * The studio's backend on art.jabrod.com: jabrod.com's /api/art routes, reached on the same
 * origin with the Jabrod session cookie. Accounts, AI and credits are there, not here.
 * NEXT_PUBLIC_ART_API points somewhere else (another host running a compatible API).
 */
import { upload as blobUpload } from "@vercel/blob/client"
import type { AssetRef, BoardDoc } from "@/lib/board"
import { parseBoardDoc } from "@/lib/board"
import { splitEvents } from "@/lib/chat-events"
import { early } from "@/lib/early"
import { ArtError, type Board, type BoardStore, type BoardSummary, type Chat, type ChatMessage, type AppOffer, type AppRun, type Ask, type ChatEvent, type ConnectedApp, type Folder, type LibraryAsset, type MarketSkill, type Me, type Memory, type Models, type SaveResult } from "./types"

const BASE = `${process.env.NEXT_PUBLIC_ART_API ?? ""}/api/art`

/** sessionStorage flag: silent sign-in (prompt=none) was already tried in this tab session. */
const SSO_TRIED = "jabrod-sso-tried"

async function call<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init
  let res: Response
  try {
    res = await ((!init.method && early(path)) || fetch(`${BASE}${path}`, {
      credentials: "include",
      cache: "no-store",
      ...rest,
      headers: json === undefined ? rest.headers : { "content-type": "application/json", ...rest.headers },
      body: json === undefined ? rest.body : JSON.stringify(json),
    }))
  } catch {
    throw new ArtError("Couldn't reach Jabrod. Check your connection and try again.", "network")
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok) {
    const message = typeof body?.error_description === "string" ? body.error_description : `Something went wrong (${res.status}). Try again.`
    throw new ArtError(message, typeof body?.error === "string" ? body.error : "error", res.status)
  }
  return body as T
}

const toBoard = (b: { id: string; title: string; doc: unknown; updatedAt: string }): Board => ({ ...b, doc: parseBoardDoc(b.doc) })

/** The person's own folder in the store. Files go nowhere else, and it stays the same while they are signed in. */
let folder: Promise<string> | null = null
const ownFolder = () =>
  (folder ??= call<{ folder: string }>("/upload").then(
    (r) => r.folder,
    (e) => {
      folder = null
      throw e
    },
  ))

const ATTACHED = /^(application\/(pdf|msword|rtf|epub\+zip|zip|vnd\.(ms-(excel|powerpoint)|openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|oasis\.opendocument\.(text|spreadsheet|presentation)))|text\/(plain|csv)|image\/(png|jpeg|webp|gif|avif|heic|heif|tiff|bmp)|video\/(mp4|webm|quicktime)|audio\/(mpeg|wav|x-wav|ogg|webm|mp4|aac|x-m4a|flac))$/

/** Sends a file straight from the browser to the store. */
async function send(file: File, to: "uploads" | "attached", about: Record<string, unknown>, type: string, onProgress?: (fraction: number) => void) {
  // letters and digits only, and still its own ending
  const name = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/^[._]+/, "").slice(-80) || "file"
  try {
    return await blobUpload(`${await ownFolder()}${to}/${name}`, file, {
      access: "public",
      handleUploadUrl: `${BASE}/upload`,
      clientPayload: JSON.stringify({ ...about, size: file.size }),
      multipart: file.size > 20 * 1024 * 1024,
      contentType: type,
      onUploadProgress: (p) => onProgress?.(p.percentage / 100),
    })
  } catch (error) {
    if (error instanceof ArtError) throw error
    const message = error instanceof Error ? error.message : ""
    throw new ArtError(message.includes("not allowed") || message.includes("size") ? `${file.name} can't be uploaded: ${message}` : `Couldn't upload ${file.name}. Try again.`, "upload")
  }
}

/** How long a reply may be quiet before the saved chat is asked for it, ms. */
const QUIET = 12_000

/** The reply in a saved chat to a message sent at `since` by the server's clock, which counts in whole seconds. */
export function answered(messages: ChatMessage[], since: number) {
  const last = messages.at(-1)
  return last?.role === "assistant" && Date.parse(last.createdAt) >= since - 1000 ? last : null
}

export const remoteStore: BoardStore = {
  mode: "remote",
  me: async () => {
    try {
      const me = await call<Me>("/me")
      // signed in: a later expiry may try silent sign-in once more
      try {
        sessionStorage.removeItem(SSO_TRIED)
      } catch {}
      return me
    } catch (error) {
      if (error instanceof ArtError && error.status === 401) {
        const next = typeof window === "undefined" ? "/studio" : window.location.pathname + window.location.search
        // Silent sign-in, once per browser session: jabrod.com answers with no screen, signed in
        // if the person already is there, or quietly signed out (then the sign-in screen shows).
        if (typeof window !== "undefined") {
          let tried = true
          try {
            tried = sessionStorage.getItem(SSO_TRIED) === "1"
            if (!tried) sessionStorage.setItem(SSO_TRIED, "1")
          } catch {}
          if (!tried) {
            window.location.assign(`/auth/start?prompt=none&next=${encodeURIComponent(next)}`)
            return new Promise<Me>(() => {}) // the page is leaving; keep the loading screen
          }
        }
        return { signedIn: false, signInUrl: `/sign-in?next=${encodeURIComponent(next)}` }
      }
      throw error
    }
  },
  models: () => call<Models>("/models"),
  listBoards: async () => (await call<{ boards: BoardSummary[] }>("/boards")).boards,
  createBoard: async (title) => toBoard((await call<{ board: Board }>("/boards", { method: "POST", json: { title } })).board),
  getBoard: async (id) => toBoard((await call<{ board: Board }>(`/boards/${id}`)).board),
  saveBoard: async (id, change, updatedAt) => {
    try {
      return await call<SaveResult>(`/boards/${id}`, { method: "PUT", json: { ...change, updatedAt } })
    } catch (error) {
      if (error instanceof ArtError && error.status === 409) return { conflict: true }
      throw error
    }
  },
  deleteBoard: async (id) => {
    await call(`/boards/${id}`, { method: "DELETE" })
  },
  upload: async (file, boardId, info, onProgress) => {
    const blob = await send(file, "uploads", { boardId, kind: info.kind }, file.type, onProgress)
    const { asset } = await call<{ asset: AssetRef }>("/assets", {
      method: "POST",
      json: { boardId, url: blob.url, pathname: blob.pathname, name: file.name, mime: file.type, bytes: file.size, ...info },
    })
    return asset
  },
  attach: async (file) => (await send(file, "attached", { kind: "attached" }, ATTACHED.test(file.type) ? file.type : "application/octet-stream")).url,
  resolveUrl: async (asset) => asset.url,
  generateImage: (req) => call("/generate/image", { method: "POST", json: req }),
  generateSpeech: (req) => call("/generate/speech", { method: "POST", json: req }),
  startVideo: (req) => call("/generate/video", { method: "POST", json: req }),
  videoStatus: (job, boardId, prompt) =>
    call(`/generate/video/status?job=${encodeURIComponent(job)}&board=${encodeURIComponent(boardId ?? "")}&prompt=${encodeURIComponent((prompt ?? "").slice(0, 300))}`),
  changeAssets: async (ids, change) => (await call<{ assets: LibraryAsset[] }>("/assets", { method: "PATCH", json: { ids, ...change } })).assets,
  removeAssets: async (ids) => (await call<{ removed: string[] }>("/assets", { method: "DELETE", json: { ids } })).removed,
  keepPoster: async (id, picture) => void (await call(`/assets/poster?id=${id}`, { method: "POST", body: picture, headers: { "content-type": picture.type } })),
  listFolders: async () => (await call<{ folders: Folder[] }>("/assets/folders")).folders,
  importLink: async (url) => (await call<{ asset: LibraryAsset }>("/assets/link", { method: "POST", json: { url } })).asset,
  editImage: (req) => call("/generate/edit", { method: "POST", json: req }),
  improvePrompt: (text, kind) => call("/generate/prompt", { method: "POST", json: { text, kind } }),
  listAssets: async (kind, before, filter = {}) => {
    const q = new URLSearchParams()
    if (kind) q.set("kind", kind)
    if (before) q.set("before", before)
    for (const [k, v] of Object.entries(filter)) if (v) q.set(k, v === true ? "1" : v)
    return (await call<{ assets: LibraryAsset[] }>(`/assets?${q}`)).assets
  },
  listChats: async (opts = {}) => {
    const q = new URLSearchParams()
    if (opts.q) q.set("q", opts.q)
    if (opts.boardId) q.set("board", opts.boardId)
    return (await call<{ chats: Chat[] }>(`/chats?${q}`)).chats
  },
  createChat: async (opts) => (await call<{ chat: Chat }>("/chats", { method: "POST", json: opts })).chat,
  getChat: (id) => call<{ chat: Chat; messages: ChatMessage[] }>(`/chats/${id}`),
  updateChat: async (id, change) => (await call<{ chat: Chat }>(`/chats/${id}`, { method: "PATCH", json: change })).chat,
  deleteChat: async (id) => {
    await call(`/chats/${id}`, { method: "DELETE" })
  },
  answerAsk: async (chatId, askId, allow) => (await call<{ ask: Ask }>(`/chats/${chatId}/asks`, { method: "POST", json: { ask: askId, allow } })).ask,
  listApps: () => call<{ apps: ConnectedApp[]; offers: AppOffer[] }>("/apps"),
  connectApp: (app) => call<{ app?: ConnectedApp; signIn?: string }>("/apps", { method: "POST", json: app }),
  startApp: async (chatId, app) => (await call<{ app: AppRun }>(`/chats/${chatId}/app`, { method: "POST", json: { app } })).app,
  disconnectApp: async (id) => {
    await call(`/apps/${id}`, { method: "DELETE" })
  },
  memory: () => call<Memory>("/memory"),
  changeMemory: (change) => call<Memory>("/memory", { method: "PATCH", json: change }),
  transcribe: (wav) => call("/transcribe", { method: "POST", body: wav, headers: { "content-type": "audio/wav" } }),
  designNow: (id, draft, page) => call(`/apps/design?${new URLSearchParams({ id, ...(draft && { draft }), ...(page && { page: String(page) }) })}`),
  openPage: (url) => call(`/page?url=${encodeURIComponent(url)}`),
  listSkills: async () => (await call<{ skills: MarketSkill[] }>("/skills")).skills,
  skillText: async (id) => (await call<{ text: string }>(`/skills/${id.split("/").map(encodeURIComponent).join("/")}`)).text,
  sendMessage: async (chatId, content, model, onDelta, signal, options, on) => {
    const stalled = new AbortController()
    const began = performance.now()
    let heard = began
    let reply: { chat: Chat; message: ChatMessage } | null = null
    const look = async () => {
      const at = performance.now()
      const r = await fetch(`${BASE}/chats/${chatId}`, { credentials: "include", cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000) })
      if (!r.ok) return null
      const { chat, messages } = (await r.json()) as { chat: Chat; messages: ChatMessage[] }
      const message = answered(messages, Date.parse(r.headers.get("date") ?? "") - (at - began))
      return message && { chat, message }
    }
    // a connection can die without a word while the answer is already in the chat
    let looking = false
    const watch = setInterval(async () => {
      if (looking || performance.now() - heard < QUIET) return
      looking = true
      reply = await look().catch(() => null)
      looking = false
      if (reply) stalled.abort()
    }, 5000)
    const late = async () => {
      for (let i = 0; i < 3 && !reply && !signal?.aborted; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1500 * i))
        reply = await look().catch(() => null)
      }
      return reply && { title: reply.chat.title, reply: reply.message }
    }
    let res: Response
    try {
      res = await fetch(`${BASE}/chats/${chatId}/messages`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        // a picture's address is the server's to know
        body: JSON.stringify({ content, model, ...options, events: true, files: options?.files?.map((f) => (f.kind === "image" ? { kind: f.kind, name: f.name, assetId: f.assetId, original: f.original } : f)) }),
        signal: signal ? AbortSignal.any([signal, stalled.signal]) : stalled.signal,
      })
    } catch (error) {
      clearInterval(watch)
      if (signal?.aborted) return { title: "" }
      const got = await late()
      if (got) return got
      throw new ArtError("Couldn't reach Jabrod. Check your connection and try again.", "network")
    }
    if (!res.ok || !res.body) {
      clearInterval(watch)
      const body = (await res.json().catch(() => null)) as Record<string, string> | null
      throw new ArtError(body?.error_description ?? `Something went wrong (${res.status}). Try again.`, body?.error ?? "error", res.status)
    }
    const title = decodeURIComponent(res.headers.get("x-chat-title") ?? "")
    const saved = res.headers.get("x-message-id")
    if (saved) on?.saved?.(saved)
    const words = splitEvents(onDelta, (e) => on?.event?.(e))
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    heard = performance.now()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        heard = performance.now()
        words(decoder.decode(value, { stream: true }))
      }
    } catch {
      clearInterval(watch)
      if (!signal?.aborted) {
        const got = await late()
        if (got) return got
        throw new ArtError("The reply was cut off. Try again.", "network")
      }
    } finally {
      clearInterval(watch)
    }
    return { title }
  },
}

export type { BoardDoc }

"use client"

/**
 * The studio's conversation. The composer makes a chat reply, an image, a video or a voiceover, and
 * all of them land here in order. Replies are on the server; media made in the chat is remembered by
 * lib/making.ts. What the assistant builds (pages, apps, drawings, programs) opens beside the chat.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AppWindow, Clapperboard, FileText, Image as ImageIcon, LayoutTemplate, Plus, SquareTerminal } from "lucide-react"
import { BASE, pub, useApp } from "@/lib/app-state"
import { artifactsIn, type Artifact } from "@/lib/artifacts"
import { ARTWORK } from "@/lib/artwork"
import type { AssetRef } from "@/lib/board"
import { firstAssets, assetsKey, keepChat, keptChat, loadChat, useKept } from "@/lib/kept"
import { KIND, type StudioKind } from "@/lib/kinds"
import { pickChat, pickImage, pickVideo, pickVoice, useMaker } from "@/lib/maker"
import { make, retry, useMaking, type Making } from "@/lib/making"
import { morph, usePresence, writer } from "@/lib/motion"
import { ArtError, store, type ChatMessage, type LibraryAsset } from "@/lib/store"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { Lightbox, MediaCard, type CardAsset } from "@/components/studio/MediaCard"
import { Stage } from "@/components/studio/Stage"
import { ArtifactPanel } from "./ArtifactPanel"
import { buildRequest, Composer } from "./Composer"
import { CopyButton, Markdown } from "./Markdown"
import { MediaTurn } from "./MediaTurn"
import { ModelWall } from "./ModelWall"

const MODEL_KEY = "jabrod-art:chat-model"

const STARTERS = [
  { icon: AppWindow, label: "Build an app", text: "Build an app that " },
  { icon: LayoutTemplate, label: "Design a page", text: "Design a web page for " },
  { icon: SquareTerminal, label: "Write code", text: "Write a program that " },
  { icon: FileText, label: "Write a document", text: "Write a document about " },
]

const editsKey = (chatId: string) => `jabrod-art:edits:${chatId}`
const NONE: Making[] = []

/** Artifacts of a message, worked out once for each version of it. */
const parsed = new WeakMap<ChatMessage, Artifact[]>()
const artifactsOf = (m: ChatMessage) => {
  let a = parsed.get(m)
  if (!a) parsed.set(m, (a = m.role === "assistant" && m.content.includes("```") ? artifactsIn(m.id, m.content) : []))
  return a
}

interface Props {
  /** An existing chat; none = a new chat that starts on the first message. */
  chatId?: string
  /** Panel mode inside a board: the chat is attached to it, prompts and media add straight to it. */
  boardId?: string
  compact?: boolean
  onAddPrompt?: (prompt: string) => void
  onAddAssets?: (assets: AssetRef[], prompt: string) => void
  onChatCreated?: (id: string) => void
}

export function ChatView({ chatId: initialId, boardId, compact, onAddPrompt, onAddAssets, onChatCreated }: Props) {
  const models = useApp((s) => s.models)
  const { upsertChat, toast, loadMe } = useApp.getState()
  const opened = useState(() => new Date().toISOString())[0]
  const before = initialId ? keptChat(initialId) : undefined
  const [chatId, setChatId] = useState(initialId)
  const [messages, setMessages] = useState<ChatMessage[]>(before?.messages ?? [])
  const [loading, setLoading] = useState(Boolean(initialId && !before))
  const [input, setInput] = useState("")
  const [kind, setKind] = useState<StudioKind>("chat")
  const [starting, setStarting] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [model, setModel] = useState<string>(before?.model ?? "")
  const [openArtifact, setOpenArtifact] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const made = useMaking((s) => (chatId ? s.chats[chatId] : undefined)) ?? NONE
  const settings = useMaker((s) => s.s)
  const setMaker = useMaker((s) => s.set)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)
  const busyRef = useRef(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emptyRef = useRef(false)

  const chatModels = useMemo(() => models?.chat ?? [], [models])

  // Model: the chat's own, else the last one picked, else the default. A model that's gone falls back too.
  useEffect(() => {
    if (chatModels.length === 0 || chatModels.some((m) => m.id === model)) return
    let saved: string | null = null
    try {
      saved = localStorage.getItem(MODEL_KEY)
    } catch {}
    setModel(chatModels.find((m) => m.id === saved)?.id ?? chatModels.find((m) => m.default)?.id ?? chatModels[0].id)
  }, [chatModels, model])

  useEffect(() => {
    setChatId(initialId)
    if (!initialId) {
      setMessages([])
      setLoading(false)
      return
    }
    let live = true
    const cached = keptChat(initialId)
    setLoading(!cached)
    if (cached) setMessages(cached.messages)
    useMaking.getState().open(initialId)
    try {
      setEdits(JSON.parse(localStorage.getItem(editsKey(initialId)) ?? "{}"))
    } catch {}
    loadChat(initialId)
      .then(({ model, messages }) => {
        // a message sent while this loaded is newer than what came back
        if (!live || busyRef.current) return
        setMessages(messages)
        setModel(model)
        stickRef.current = true
      })
      .catch((e) => live && toast(e instanceof Error ? e.message : "Couldn't open this chat.", "error"))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [initialId, toast])

  // Coming back to this chat shows it at once.
  useEffect(() => {
    if (chatId && !streaming && messages.length > 0) keepChat(chatId, { model, messages })
  }, [chatId, streaming, messages, model])

  // Keep the newest turn in view while it arrives, unless the person scrolled up.
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [messages, made])

  // Everything built in this chat. Its place in the chat names it, so edits survive a reload.
  // A page in several files runs once the reply has brought them all.
  const artifacts = useMemo(() => {
    const now = streaming ? messages[messages.length - 1]?.id : undefined
    return messages.flatMap(artifactsOf).map((a, i) => ({ ...a, id: `${i}.${a.lang}`, complete: a.complete && !(a.parts && a.messageId === now) }))
  }, [messages, streaming])
  const artifactsRef = useRef(artifacts)
  artifactsRef.current = artifacts

  // Something being built right now opens beside the chat when there's room.
  const seen = useRef(0)
  const panelRef = useRef(false)
  panelRef.current = openArtifact !== null
  useEffect(() => {
    const last = artifacts[artifacts.length - 1]
    if (streaming && last?.view && artifacts.length > seen.current && !compact && window.innerWidth >= 1024) {
      if (panelRef.current) setOpenArtifact(last.id)
      else morph(() => setOpenArtifact(last.id))
    }
    seen.current = artifacts.length
  }, [artifacts, streaming, compact])

  const showCode = useCallback((code: string) => {
    const a = [...artifactsRef.current].reverse().find((x) => x.code.trim() === code.trim())
    if (!a) return
    if (panelRef.current || window.innerWidth < 1024 || compact) setOpenArtifact(a.id)
    else morph(() => setOpenArtifact(a.id))
  }, [compact])
  const closeArtifact = useCallback(() => (window.innerWidth < 1024 || compact ? setOpenArtifact(null) : morph(() => setOpenArtifact(null))), [compact])

  const edit = (id: string, code: string | null) => {
    const { [id]: _, ...rest } = edits
    const next = code === null ? rest : { ...edits, [id]: code }
    setEdits(next)
    try {
      if (chatId) localStorage.setItem(editsKey(chatId), JSON.stringify(next))
    } catch {}
  }

  const compose = useCallback((k: StudioKind, text: string) => {
    setKind(k)
    setInput(text)
    requestAnimationFrame(() => {
      const t = inputRef.current
      t?.focus()
      t?.setSelectionRange(text.length, text.length)
    })
  }, [])

  const onScroll = () => {
    const el = scrollRef.current
    if (el) stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const pickModel = (id: string) => {
    setModel(id)
    try {
      localStorage.setItem(MODEL_KEY, id)
    } catch {}
    if (chatId) store.updateChat(chatId, { model: id }).catch(() => undefined)
  }

  /** The chat's id, making the chat on its first message. */
  const ensureChat = useCallback(
    async (title?: string) => {
      if (chatId) return chatId
      const chat = await store.createChat({ model, boardId: boardId ?? null, title })
      setChatId(chat.id)
      upsertChat(chat)
      // Change the address without remounting this view (the reply is streaming into it).
      if (!compact) window.history.replaceState(null, "", `${BASE}/c/${chat.id}`)
      return chat.id
    },
    [chatId, model, boardId, compact, upsertChat],
  )

  async function makeMedia() {
    const text = input.trim()
    if (!text || kind === "chat" || starting) return
    const built = buildRequest(kind, models, text, boardId ?? null)
    if (!built) return
    setStarting(true)
    setInput("")
    stickRef.current = true
    try {
      const id = await ensureChat(text.replace(/\s+/g, " ").slice(0, 60))
      // leaving the home screen, the composer travels to the foot of the chat
      const start = () => make(id, built.request, built)
      if (messages.length + made.length === 0 && !compact) morph(start)
      else start()
      onChatCreated?.(id)
      const chat = useApp.getState().chats.find((c) => c.id === id)
      if (chat) upsertChat({ ...chat, updatedAt: new Date().toISOString() })
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error")
      setInput((cur) => cur || text)
    } finally {
      setStarting(false)
      inputRef.current?.focus()
    }
  }

  const send = useCallback(
    async (textArg?: string) => {
      const text = (textArg ?? input).trim()
      if (!text || streaming) return
      setInput("")
      stickRef.current = true
      let id = chatId
      const now = new Date().toISOString()
      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", content: text, createdAt: now }
      const replyId = `a-${Date.now()}`
      busyRef.current = true
      const start = () => {
        setMessages((m) => [...m, userMsg, { id: replyId, role: "assistant", content: "", model, createdAt: now }])
        setStreaming(true)
      }
      if (emptyRef.current && !compact) morph(start)
      else start()
      const out = writer((content) => setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, content } : x))))
      try {
        if (!id) {
          id = await ensureChat()
          onChatCreated?.(id)
        }
        const controller = new AbortController()
        abortRef.current = controller
        const { title } = await store.sendMessage(
          id,
          text,
          model,
          out.add,
          controller.signal,
          pickChat(chatModels.find((m) => m.id === model), useMaker.getState().s),
        )
        if (controller.signal.aborted) out.flush()
        await out.end()
        upsertChat({ id, title: title || text.slice(0, 60), model, boardId: boardId ?? null, updatedAt: new Date().toISOString() })
        loadMe()
      } catch (e) {
        out.flush()
        const message = e instanceof ArtError || e instanceof Error ? e.message : "The assistant couldn't answer. Try again."
        setMessages((m) => m.filter((x) => !(x.id === replyId && !x.content)))
        toast(message, "error")
        if (e instanceof ArtError && (e.code === "insufficient_credits" || e.code === "pro_required")) {
          loadMe()
          useApp.getState().openPlans(message)
        }
        setInput((cur) => cur || text)
      } finally {
        abortRef.current = null
        busyRef.current = false
        setStreaming(false)
        inputRef.current?.focus()
      }
    },
    [input, streaming, chatId, model, boardId, compact, chatModels, ensureChat, upsertChat, onChatCreated, toast, loadMe],
  )

  const stop = () => abortRef.current?.abort()

  const promptCard = useCallback(
    (prompt: string) => (
      <div className="not-prose my-4 overflow-hidden rounded-2xl bg-paper-3">
        <div className="flex items-start gap-2 px-4 py-3">
          <p className="min-w-0 flex-1 whitespace-pre-wrap text-[14.5px] leading-6 text-ink">{prompt}</p>
          <CopyButton text={prompt} />
        </div>
        <div className="flex flex-wrap gap-1.5 px-3 pb-3">
          <button className="btn-ghost" onClick={() => compose("image", prompt)}>
            <ImageIcon className="size-4" /> Image
          </button>
          <button className="btn-ghost" onClick={() => compose("video", prompt)}>
            <Clapperboard className="size-4" /> Video
          </button>
          {onAddPrompt ? (
            <button className="btn-ghost" onClick={() => onAddPrompt(prompt)}>
              <Plus className="size-3.5" /> Add to board
            </button>
          ) : (
            <BoardPicker items={() => [{ kind: "prompt", text: prompt }]} className="btn-ghost" />
          )}
        </div>
      </div>
    ),
    [onAddPrompt, compose],
  )

  const again = useCallback((m: Making) => chatId && retry(chatId, m), [chatId])
  const reuse = useCallback((m: Making) => compose(m.kind, m.prompt), [compose])

  const empty = !loading && messages.length === 0 && made.length === 0
  emptyRef.current = empty

  // Replies and media in one order.
  const turns = useMemo(
    () =>
      [...messages.map((message) => ({ at: message.createdAt, message, making: undefined })), ...made.map((making) => ({ at: making.createdAt, message: undefined, making }))].sort((a, b) => a.at.localeCompare(b.at)),
    [messages, made],
  )
  const lastId = messages[messages.length - 1]?.id

  const useAsImage = useCallback((p: string) => compose("image", p), [compose])
  const picked = useMemo(() => ({ chat: model, image: pickImage(models, settings)?.model.id, video: pickVideo(models, settings)?.model.id, audio: pickVoice(models, settings)?.model.id }), [model, models, settings])
  const pickFromWall = useCallback(
    (k: StudioKind, id: string) => {
      if (k === "chat") {
        setModel(id)
        try {
          localStorage.setItem(MODEL_KEY, id)
        } catch {}
      } else setMaker(k === "image" ? { imageModel: id } : k === "video" ? { videoModel: id } : { voiceModel: id })
      setKind(k)
      inputRef.current?.focus()
    },
    [setMaker],
  )
  const panel = usePresence(compact ? openArtifact : null)
  const openId = compact ? panel.shown : openArtifact

  const composer = (
    <Composer
      kind={kind}
      onKind={setKind}
      value={input}
      onChange={setInput}
      onSubmit={() => (kind === "chat" ? send() : makeMedia())}
      busy={starting}
      onStop={kind === "chat" && streaming ? stop : undefined}
      chatModel={model}
      onChatModel={pickModel}
      compact={compact}
      rows={empty ? 3 : 1}
      inputRef={inputRef}
    />
  )

  if (empty && !compact)
    return (
      <div className="relative h-full overflow-y-auto overflow-x-hidden scroll-thin" data-kind={kind}>
        <Stage onUse={useAsImage} className="h-[min(74vh,720px)]" />
        <div className="pointer-events-none relative mx-auto max-w-4xl px-4 pb-20 pt-[clamp(140px,30vh,320px)] sm:px-6 [&>*]:pointer-events-auto">
          <h1 key={kind} className="rise font-display pb-7 text-5xl sm:text-7xl">
            {KIND[kind].title}
          </h1>
          {composer}
          {kind === "chat" && (
            <div className="rise mt-4 flex min-h-9 flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s.label} className="btn-ghost" onClick={() => compose("chat", s.text)}>
                  <s.icon className="size-4" /> {s.label}
                </button>
              ))}
            </div>
          )}
          {(kind === "image" || kind === "video") && (
            <div className="rise mt-4 flex gap-2">
              {ARTWORK.map((a) => (
                <button key={a.src} type="button" onClick={() => compose(kind, a.prompt)} aria-label={`Use this prompt: ${a.prompt}`} title={a.prompt} className="h-9 w-16 overflow-hidden rounded-lg transition-transform hover:scale-105 active:scale-95">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pub(a.src)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {kind === "audio" && <div className="mt-4 h-9" />}
          <Recent />
          {models && models.chat.length > 0 && (
            <ModelWall
              models={models}
              picked={picked}
              onPick={pickFromWall}
            />
          )}
        </div>
      </div>
    )

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto scroll-thin">
          <div className={`mx-auto w-full ${compact ? "px-4 py-4" : "max-w-3xl px-4 py-8 sm:px-6"}`}>
            {loading && (
              <div role="status" aria-label="Opening the chat">
                <div className="skeleton ml-auto h-11 w-1/2 rounded-3xl" />
                <div className="skeleton mt-8 h-4 w-11/12 rounded-full" />
                <div className="skeleton mt-3 h-4 w-4/5 rounded-full" />
                <div className="skeleton mt-3 h-4 w-3/5 rounded-full" />
              </div>
            )}
            {turns.map(({ message: m, making }) =>
              making ? (
                <MediaTurn key={making.id} fresh={making.createdAt > opened} making={making} onRetry={again} onReuse={reuse} onAdd={onAddAssets} />
              ) : m!.role === "user" ? (
                <div key={m!.id} className={`mb-6 flex justify-end ${m!.createdAt > opened ? "rise" : ""}`}>
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-paper-3 px-4 py-2.5 text-[15px] leading-6 text-ink">{m!.content}</div>
                </div>
              ) : (
                <div key={m!.id} className="group mb-10">
                  {m!.content ? (
                    <Markdown text={m!.content} renderPrompt={promptCard} onOpen={showCode} />
                  ) : (
                    <span className="inline-flex gap-1.5 py-2" role="status" aria-label="Thinking">
                      {[0, 1, 2].map((d) => (
                        <span key={d} className="bob size-2 rounded-full bg-ink/80" style={{ animationDuration: "1s", animationDelay: `${d * 140}ms` }} />
                      ))}
                    </span>
                  )}
                  {m!.content && !(streaming && m!.id === lastId) && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <CopyButton text={m!.content} />
                      {m!.model && <span className="text-[12.5px] text-[var(--faint)]">{chatModels.find((x) => x.id === m!.model)?.label ?? m!.model}</span>}
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
        <div className={compact ? "p-2.5 pt-1" : "mx-auto w-full max-w-3xl px-3 pb-3 pt-1 sm:px-6 sm:pb-5"}>{composer}</div>
      </div>
      {openId && artifacts.length > 0 && (
        <ArtifactPanel
          artifacts={artifacts}
          openId={openId}
          leaving={panel.leaving}
          onOpen={setOpenArtifact}
          onClose={closeArtifact}
          edits={edits}
          onEdit={edit}
          overlay={compact}
          onFix={(a, error) => {
            if (window.innerWidth < 1024 || compact) setOpenArtifact(null)
            const changed = edits[a.id] !== undefined ? `\n\nThis is the version I'm running:\n\n\`\`\`${a.lang}\n${edits[a.id]}\n\`\`\`` : ""
            compose("chat", `${a.title} fails with this error. Fix it and send the whole file again:\n\n${error}${changed}`)
          }}
        />
      )}
    </div>
  )
}

/** The person's newest pictures and clips. */
const Recent = memo(function Recent() {
  const [all] = useKept<LibraryAsset[]>(assetsKey(), () => store.listAssets(), undefined, firstAssets())
  const assets = useMemo(() => (all ?? []).filter((x) => x.kind !== "audio").slice(0, 10), [all])
  const [view, setView] = useState<CardAsset | null>(null)
  if (assets.length === 0) return null
  return (
    <section aria-labelledby="recent" className="fade mt-14">
      <h2 id="recent" className="font-display text-3xl">
        Recent
      </h2>
      <div className="-mx-4 mt-5 flex gap-3 overflow-x-auto px-4 pb-3 scroll-thin sm:-mx-6 sm:px-6">
        {assets.map((a) => (
          <div key={a.id} className="h-52 shrink-0" style={{ aspectRatio: a.width && a.height ? `${a.width} / ${a.height}` : "16 / 9" }}>
            <MediaCard asset={a} fill onOpen={() => setView(a)} />
          </div>
        ))}
      </div>
      <Lightbox asset={view} onClose={() => setView(null)} />
    </section>
  )
})

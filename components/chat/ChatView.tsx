"use client"

/**
 * The studio's conversation. The composer makes a chat reply, an image, a video or a voiceover, and
 * all of them land here in order. Replies are on the server; media made in the chat is remembered by
 * lib/making.ts. What the assistant builds (pages, apps, drawings, programs) opens beside the chat.
 */
import { createPortal } from "react-dom"
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AppWindow, ArrowDown, Clapperboard, FileText, Globe, Image as ImageIcon, List, Palette, Pencil, Plus, RefreshCw, RotateCcw, SquareTerminal, Upload } from "lucide-react"
import { BASE, useApp } from "@/lib/app-state"
import { artifactsIn, gather, type Artifact } from "@/lib/artifacts"
import { filesIn } from "@/lib/project"
import type { AssetRef } from "@/lib/board"
import { CHAT, close as without, corner, join, load, order, pack, paneOf, panes, reset, resize, settle, shown, start, type Dock as Layout } from "@/lib/panes"
import { addressOf, pageOf, useBrowser } from "@/lib/browse"
import { useDesign } from "@/lib/design-now"
import { appsFor } from "@/lib/apps"
import { Opening } from "@/components/chat/Opening"
import { firstAssets, assetsKey, keepChat, keptChat, loadChat, useKept } from "@/lib/kept"
import { beginWriting, endWriting, followWriting, tellWriting, writingIn } from "@/lib/writing"
import { KIND, type StudioKind } from "@/lib/kinds"
import { CHAT_MODEL_KEY, pickChat, pickImage, pickVideo, pickVoice, useMaker, videoModelChange } from "@/lib/maker"
import { make, note, retry, useMaking, type Making } from "@/lib/making"
import { morph, usePresence, writer } from "@/lib/motion"
import { ArtError, store, type AppRun, type ChatEvent, type ChatMessage, type LibraryAsset, type MadeFile } from "@/lib/store"
import { BoardPicker } from "@/components/ui/BoardPicker"
import { MediaCard } from "@/components/studio/MediaCard"
import { plain } from "@/lib/places"
import { asLibrary, tell } from "@/lib/library"
import { family, useViewer } from "@/lib/viewer"
import { ClipComing, useClips } from "./Clips"
import { ChatName, Dock, useWide } from "./Dock"
import { Stage } from "@/components/studio/Stage"
import { AppsDialog } from "./AppsDialog"
import type { Part } from "@/lib/pick"
import { ArtifactPanel, type Left, type RunState } from "./ArtifactPanel"
import { Overview, type Source } from "./Overview"
import { Toggles, TOP, VIEW_ICON, type PanelTab, type View } from "./PanelBar"
import { EFFORT } from "@/components/ui/ModelPicker"
import { Sent } from "./Attach"
import { buildRequest, Composer } from "./Composer"
import { CopyButton, Markdown } from "./Markdown"
import { FileCards, fileIcon, lookOf } from "./Files"
import { MediaTurn } from "./MediaTurn"
import { ModelWall } from "./ModelWall"
import { Designs } from "@/components/studio/Designs"
import { promptOf, subjectOf, type Design } from "@/lib/designs"
import { useMaterials } from "@/lib/materials"
import { SkillsDialog } from "./SkillsDialog"
import { AppCard } from "./RunningApp"
import { Asks, Going, Work, type LogStep } from "./Steps"
import { pieces, withoutNumbers } from "@/lib/turns"
import { useReading } from "./useReading"
import { useExtras } from "./useExtras"

const OVERVIEW_KEY = "jabrod-art:overview"
/** the tab with every command of the chat */
const TERMINAL = "terminal"
/** the tab with the picture being worked on */
const PICTURE = "picture"
/** the Canva design this chat works on */
const DESIGN = "design"

/** how the panes stood last time, in this browser */
const LAYOUT_KEY = "jabrod-art:layout"
const keptLayout = () => {
  try {
    const width = Number(localStorage.getItem("jabrod-art-width-panel"))
    return load(localStorage.getItem(LAYOUT_KEY)) ?? (width ? start(1 - width / (window.innerWidth - 264)) : null)
  } catch {
    return null
  }
}
const keepLayout = (layout: string) => {
  try {
    localStorage.setItem(LAYOUT_KEY, layout)
  } catch {}
}

const editsKey = (chatId: string) => `jabrod-art:edits:${chatId}`
const NONE: Making[] = []
const NO_STEPS: LogStep[] = []

/** What a reply saved as a document is called: its first heading, or its first words. */
const headingOf = (text: string) => (/^#{1,3}\s+(.+)$/m.exec(text)?.[1] ?? text.trim().split("\n")[0]).replace(/[*_`#]/g, "").trim().slice(0, 60) || "Document"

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
  /** Called with a new chat's id just before the address becomes its own. */
  onStart?: (id: string) => void
}

export function ChatView({ chatId: initialId, boardId, compact, onAddPrompt, onAddAssets, onChatCreated, onStart }: Props) {
  const models = useApp((s) => s.models)
  const { upsertChat, toast, loadMe } = useApp.getState()
  const opened = useState(() => new Date().toISOString())[0]
  const before = initialId ? keptChat(initialId) : undefined
  const [chatId, setChatId] = useState(initialId)
  const [messages, setMessages] = useState<ChatMessage[]>(before?.messages ?? [])
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const [loading, setLoading] = useState(Boolean(initialId && !before))
  /** why this chat didn't open */
  const [lost, setLost] = useState<string>()
  const [tries, setTries] = useState(0)
  const [input, setInput] = useState("")
  const [kind, setKind] = useState<StudioKind>("chat")
  const [starting, setStarting] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const showTabRef = useRef<(id: string) => void>(() => {})
  const openRef = useRef<string | null>(null)
  const [model, setModel] = useState<string>(before?.model ?? "")
  const [openArtifact, setOpenArtifact] = useState<string | null>(null)
  /** artifacts with a tab of their own in the panel */
  const [tabbed, setTabbed] = useState<string[]>([])
  /** where the chat and the panes beside it stand, and which tabs each has */
  const [layout, setLayout] = useState<Layout>(() => ({ root: (!compact && keptLayout()) || start(), focus: "" }))
  const one = !useWide() || Boolean(compact)
  /** what of itself each tab shows: a project, one of its files */
  const spots = useRef<Record<string, string>>({})
  const left = useRef<Record<string, Left>>({})
  const inFront = (id: string) => openArtifact !== null && (one ? openArtifact === id : panes(layout.root).some((p) => p.at === id))
  const [wantsOverview, setWantsOverview] = useState(() => {
    if (typeof window === "undefined") return false
    try {
      const kept = localStorage.getItem(OVERVIEW_KEY)
      if (kept) return kept === "on"
    } catch {}
    return window.innerWidth >= 1280
  })
  const [sheet, setSheet] = useState(false)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const made = useMaking((s) => (chatId ? s.chats[chatId] : undefined)) ?? NONE
  const { scroll, body, room, below, onScroll, hold, toEnd } = useReading(compact || loading || Boolean(lost) || messages.length + made.length > 0, [messages, made])
  const settings = useMaker((s) => s.s)
  const setMaker = useMaker((s) => s.set)
  const abortRef = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emptyRef = useRef(false)
  const panelRef = useRef(false)

  const chatModels = useMemo(() => models?.chat ?? [], [models])
  const chosen = chatModels.find((m) => m.id === model)
  const { extras: added, onPart, take, clear, restore, open: dialog, setOpen: setDialog } = useExtras(chosen?.vision, chosen?.label)
  const browser = useBrowser()
  const canBrowse = added.features.includes("browser")
  const openWeb = browser.open
  const hasDesign = useRef(false)
  const showBrowser = useCallback((url?: string) => {
    // Canva opens nowhere but in a tab of its own; the design of this chat has a picture here
    if (url && /^https:\/\/([\w-]+\.)?canva\.(com|link)\//.test(url)) return hasDesign.current ? showTabRef.current(DESIGN) : void window.open(url, "_blank", "noopener")
    const id = openWeb(url)
    if (panelRef.current || window.innerWidth < 1024 || compact) setOpenArtifact(id)
    else morph(() => setOpenArtifact(id))
  }, [openWeb, compact])
  /** A web link in the chat, or in what is open beside it, opens in the browser here. With Ctrl or the middle button it still gets a tab of its own. */
  const followHere = (e: React.MouseEvent) => {
    if (!canBrowse || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    // a document's links are in a tree of their own
    const link = e.nativeEvent.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement)
    const href = link?.getAttribute("href") ?? ""
    const url = link?.dataset.web !== undefined && /^https?:/i.test(href) && addressOf(href)
    if (!url) return
    e.preventDefault()
    showBrowser(url)
  }
  /** the picture open beside the chat; until it is put away, a message is about it */
  const [picture, setPicture] = useState<LibraryAsset | null>(null)
  const [asideId, setAsideId] = useState<string>()
  const about = picture && inFront(PICTURE) && picture.id !== asideId && added.features.includes("files") ? picture : null
  const extras = { ...added, onBrowser: canBrowse ? () => showBrowser() : undefined }
  const pickPart = useCallback((p: Part, of: string) => {
    onPart(p, of)
    setKind("chat")
    // the panel covers the message on a small screen
    if (window.innerWidth < 1024 || compact) setOpenArtifact(null)
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [onPart, compact])
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [over, setOver] = useState(false)
  const closeDialog = useCallback(() => {
    setDialog(null)
    inputRef.current?.focus()
  }, [setDialog])
  const canEdit = extras.features.includes("edit")

  // Model: the chat's own, else the last one picked, else the default. A model that's gone falls back too.
  useEffect(() => {
    if (chatModels.length === 0 || chatModels.some((m) => m.id === model)) return
    let saved: string | null = null
    try {
      saved = localStorage.getItem(CHAT_MODEL_KEY)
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
    setLost(undefined)
    if (cached) setMessages(cached.messages)
    useMaking.getState().open(initialId)
    try {
      setEdits(JSON.parse(localStorage.getItem(editsKey(initialId)) ?? "{}"))
    } catch {}
    loadChat(initialId)
      .then(({ model, messages }) => {
        // a message sent while this loaded is newer than what came back
        if (!live || busyRef.current || writingIn(initialId)) return
        setMessages(messages)
        setModel(model)
        toEnd()
      })
      .catch((e) => {
        if (!live) return
        const why = e instanceof Error ? e.message : "This chat didn't open."
        // without it there would be an empty page that looks like a new chat
        if (cached || busyRef.current) toast(why, "error")
        else setLost(why.replace(/\s*Try again\.$/, ""))
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [initialId, tries, toast, toEnd])

  // A reply that was being written when this chat was left is still being written.
  useEffect(() => {
    if (!initialId) return
    let first = true
    return followWriting(initialId, {
      now: (messages) => {
        if (busyRef.current) return
        setMessages(messages)
        setStreaming(true)
        setLoading(false)
        setLost(undefined)
        if (first) hold("mine")
        first = false
      },
      end: (messages) => {
        if (busyRef.current) return
        setMessages(messages)
        setStreaming(false)
        first = true
      },
    })
  }, [initialId, hold])

  // Coming back to this chat shows it at once.
  useEffect(() => {
    if (chatId && !streaming && messages.length > 0) keepChat(chatId, { model, messages })
  }, [chatId, streaming, messages, model])

  // Everything built in this chat. Its place in the chat names it, so edits survive a reload.
  // A page in several files runs once the reply has brought them all.
  // A reply the person asked to have as a document joins them.
  const [asDoc, setAsDoc] = useState<string | null>(null)
  const artifacts = useMemo((): Artifact[] => {
    const now = streaming ? messages[messages.length - 1]?.id : undefined
    const own = messages.find((m) => m.id === asDoc)
    const whole = own ? [{ id: `reply.${own.id}`, messageId: own.id, lang: "markdown", title: headingOf(own.content), code: own.content, complete: true, view: "markdown" as const, ext: "md" }] : []
    return [...gather(messages.flatMap(artifactsOf), now), ...whole]
  }, [messages, streaming, asDoc])
  /** the chat's projects, for the replies that change one */
  const folders = artifacts.flatMap((a) => (a.files ? a.folder! : [])).join(" ")
  const artifactsRef = useRef(artifacts)
  artifactsRef.current = artifacts

  // Something being built right now opens beside the chat when there's room.
  const seen = useRef("")
  panelRef.current = openArtifact !== null
  useEffect(() => {
    const last = artifacts.findLast((a) => !a.id.startsWith("reply."))
    const at = last ? `${last.id} ${last.messageId}` : ""
    if (streaming && last?.view && at !== seen.current && !compact && window.innerWidth >= 1024) {
      if (panelRef.current) setOpenArtifact(last.id)
      else morph(() => setOpenArtifact(last.id))
    }
    seen.current = at
  }, [artifacts, streaming, compact])

  /** Opens an artifact by its code, or a project by its id, at one of its files if given. */
  const showCode = useCallback((code: string, path?: string) => {
    const a = [...artifactsRef.current].reverse().find((x) => (x.files ? x.id === code : x.code.trim() === code.trim()))
    if (!a) return
    const id = path ? `${a.id}/${path}` : a.id
    if (panelRef.current || window.innerWidth < 1024 || compact) setOpenArtifact(id)
    else morph(() => setOpenArtifact(id))
  }, [compact])
  /** how each page and app that ran came out */
  const [runs, setRuns] = useState<Record<string, { state: RunState; error?: string }>>({})
  const onRun = useCallback((id: string, state: RunState, error?: string) => setRuns((r) => ({ ...r, [id]: { state, error } })), [])
  /** What went into a reply: what the assistant looked up and did, what it wrote, and how that ran. */
  const workOf = (m: ChatMessage): LogStep[] => {
    const live = streaming && m.id === lastId
    const steps: LogStep[] = (m.steps ?? NO_STEPS).map((s) => {
      // the reply ended before this one did
      const now = live ? s : ended(s)
      if (now.design) return { ...now, open: () => showTabRef.current(DESIGN) }
      return now.url && canBrowse ? { ...now, open: () => showBrowser(now.url) } : now
    })
    const own = artifactsOf(m)
    if (!own.length) return steps
    const files = filesIn(m.id, m.content, folders ? folders.split(" ") : [])
    const wrote = files.length
      ? files.map((f) => ({ text: f.path, lines: f.lines, complete: f.complete, open: () => showCode(f.project, f.path) }))
      : own.filter((a) => a.view).map((a) => ({ text: a.title, lines: a.code.trimEnd().split("\n").length, complete: a.complete, open: () => showCode(a.code) }))
    wrote.forEach((w, i) => steps.push({ id: `file-${i}`, tool: "file", text: w.text, state: w.complete ? "done" : live ? "run" : "failed", detail: w.complete ? `${w.lines} ${w.lines === 1 ? "line" : "lines"}` : live ? undefined : "Cut short", open: w.open }))
    // the last reply to touch it is the one that runs
    for (const a of artifacts) {
      const run = runs[a.id]
      if (a.messageId !== m.id || !run || !a.complete) continue
      steps.push({ id: `run-${a.id}`, tool: "run", text: a.title, state: run.state === "ok" ? "done" : run.state, detail: run.error, open: () => setOpenArtifact(a.id) })
    }
    return steps
  }
  const openFile = useCallback((f: MadeFile) => {
    const id = `file.${f.id}`
    setTabbed((all) => (all.includes(id) ? all : [...all, id]))
    if (panelRef.current || window.innerWidth < 1024 || compact) setOpenArtifact(id)
    else morph(() => setOpenArtifact(id))
  }, [compact])
  const openReply = useCallback((id: string) => {
    const show = () => {
      setAsDoc(id)
      setOpenArtifact(`reply.${id}`)
    }
    if (panelRef.current || window.innerWidth < 1024 || compact) show()
    else morph(show)
  }, [compact])
  /** A picture opens beside the chat where there is room, and full screen where there isn't. */
  const viewPicture = useCallback((a: AssetRef & Partial<LibraryAsset>, all: (AssetRef & Partial<LibraryAsset>)[] = [a]) => {
    if (a.kind !== "image" || compact || window.innerWidth < 1024 || a.url.startsWith("idb:")) return useViewer.getState().open(a, all)
    setPicture(asLibrary(a))
    setAsideId(undefined)
    showTabRef.current(PICTURE)
  }, [compact])
  const closeArtifact = useCallback(() => (window.innerWidth < 1024 || compact ? setOpenArtifact(null) : morph(() => setOpenArtifact(null))), [compact])

  /** What the panel shows: a page of the browser, or an artifact. One that is gone gives way to the newest. */
  const given = useMemo(() => messages.flatMap((m) => m.made ?? []), [messages])
  const apps = useMemo(() => messages.flatMap((m) => m.app ?? []), [messages])
  /** one runs at a time: the last that was started */
  const currentApp = apps.reduce<AppRun | null>((last, a) => (last && last.until > a.until ? last : a), null)?.id
  const [startingApp, setStartingApp] = useState<string | null>(null)
  const appProps = (app: AppRun) => ({
    app,
    current: app.id === currentApp,
    starting: startingApp === app.id,
    onStart: async () => {
      if (!chatId || startingApp) return
      setStartingApp(app.id)
      try {
        const now = await store.startApp(chatId, app.id)
        setMessages((all) => all.map((m) => (m.app?.id === app.id ? { ...m, app: now } : m)))
        loadMe()
      } catch (e) {
        toast(e instanceof Error ? e.message : "The app didn't start. Try again.", "error")
      } finally {
        setStartingApp(null)
      }
    },
  })
  const commands = useMemo(() => messages.flatMap((m) => (m.steps ?? NO_STEPS).filter((s) => s.tool === "run" && s.command).map((s) => (streaming && m.id === messages.at(-1)?.id ? s : ended(s)))), [messages, streaming])
  const inCanva = useDesign(messages, inFront(DESIGN))
  hasDesign.current = inCanva.now !== null
  openRef.current = openArtifact
  const isWeb = (id: string) => browser.tabs.some((t) => t.id === id)
  /** The tab something is in. */
  const tabOf = (id: string | null) =>
    !id || id === TERMINAL || id === DESIGN || id === PICTURE || isWeb(id) || given.some((f) => `file.${f.id}` === id) || apps.some((a) => `app.${a.id}` === id) ? id : ((artifacts.find((a) => a.id === id || (a.files && id.startsWith(`${a.id}/`))) ?? artifacts.at(-1))?.id ?? null)
  // whatever is on show has a tab, wherever it was opened from
  const inTab = tabOf(openArtifact)
  if (inTab && inTab !== PICTURE && inTab !== DESIGN && !isWeb(inTab) && !tabbed.includes(inTab)) setTabbed([...tabbed, inTab])
  const tabs: PanelTab[] = [
    ...tabbed.flatMap((id): PanelTab[] => {
      if (id === PICTURE) return picture ? [{ id, title: picture.name || plain(picture.prompt) || "Picture", icon: ImageIcon }] : []
      if (id === DESIGN) return inCanva.now ? [{ id, title: inCanva.version?.title || "Canva", icon: Palette, busy: Boolean(inCanva.now.doing) || inCanva.loading }] : []
      if (id === TERMINAL) return [{ id, title: "Terminal", icon: SquareTerminal, busy: commands.at(-1)?.state === "run" }]
      const a = artifacts.find((x) => x.id === id)
      const f = given.find((x) => `file.${x.id}` === id)
      const app = apps.find((x) => `app.${x.id}` === id)
      if (app) return [{ id, title: app.name, icon: AppWindow }]
      return a ? [{ id, title: a.title, view: a.view ?? "script", busy: !a.complete && streaming }] : f ? [{ id, title: f.name, icon: fileIcon(f.name) }] : []
    }),
    ...browser.tabs.map((t) => ({ id: t.id, title: pageOf(t)?.title || pageOf(t)?.url.replace(/^https:\/\/|\/$/g, "") || "New tab", busy: t.coming !== undefined })),
  ]
  const kindOf = (id: string) => (id === TERMINAL || id === PICTURE || id === DESIGN ? id : isWeb(id) ? "web" : "work")
  /** the tab on show, in the pane last used */
  const current = tabs.find((t) => t.id === inTab)?.id
  if (current) spots.current[current] = openArtifact!
  const settled = settle(layout, tabs.map((t) => ({ id: t.id, kind: kindOf(t.id) })), current)
  if (settled !== layout) setLayout(settled)
  const drawn = shown(settled.root, (id) => tabs.some((t) => t.id === id))
  /** the tabs that can be seen */
  const fronts = !current ? [] : one ? [current] : panes(drawn).map((p) => p.at!)
  const bring = (id: string) => setOpenArtifact(spots.current[id] ?? id)
  // pressed again, the tab of a project goes back to what it runs
  const openTabNow = (id: string) => setOpenArtifact(id === current ? id : (spots.current[id] ?? id))
  const kept = useRef("")
  useEffect(() => {
    if (compact) return
    const now = pack(layout.root, kindOf)
    if (kept.current && kept.current !== now) keepLayout(now)
    kept.current = now
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what a tab is never changes
  }, [layout.root, compact])
  const keepOverview = (on: boolean) => {
    setWantsOverview(on)
    try {
      localStorage.setItem(OVERVIEW_KEY, on ? "on" : "off")
    } catch {}
  }
  const closeTab = (id: string) => {
    const row = one ? panes(drawn).flatMap((p) => p.tabs) : (paneOf(drawn, id)?.tabs ?? [])
    const at = row.indexOf(id)
    const on = id === current
    const next = row[at + 1] ?? row[at - 1] ?? fronts.find((x) => x !== id)
    const drop = () => {
      if (on) setOpenArtifact(next ? (spots.current[next] ?? next) : null)
      // with the last tab gone, the overview takes its place
      if (on && !next) keepOverview(true)
      setTabbed((all) => all.filter((x) => x !== id))
      // opened again, it comes last like any other
      setLayout((l) => ({ ...l, root: without(l.root, id) }))
      browser.close(id)
    }
    if (on && !next && window.innerWidth >= 1024 && !compact) morph(drop)
    else drop()
  }
  // back to where the panel was, or else to the newest thing in it
  const lastTab = useRef<string | null>(null)
  if (openArtifact) lastTab.current = openArtifact
  const showable = given.findLast((f) => lookOf(f.name))
  const canPanel = canBrowse || inCanva.now !== null || Boolean(picture) || artifacts.length > 0 || Boolean(showable)
  const togglePanel = () => {
    if (openArtifact) return closeArtifact()
    const back = tabs.find((t) => t.id === lastTab.current || lastTab.current?.startsWith(`${t.id}/`)) ? lastTab.current : (tabs.at(-1)?.id ?? artifacts.findLast((a) => a.view)?.id ?? artifacts.at(-1)?.id)
    if (!back && showable) return openFile(showable)
    if (!back) return showBrowser()
    if (window.innerWidth < 1024) setOpenArtifact(back)
    else morph(() => setOpenArtifact(back))
  }

  // The overview: beside the chat where there is room, until the person puts it away; over it on small screens.
  useEffect(() => setBar(document.getElementById("bar-tools")), [])
  const closeSheet = useCallback(() => setSheet(false), [])
  useEffect(() => {
    if (!sheet) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeSheet()
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [sheet, closeSheet])
  const toggleOverview = () => {
    if (window.innerWidth < 1024) return setSheet((s) => !s)
    // it and the panel take turns in the same place
    const on = openArtifact ? true : !wantsOverview
    morph(() => {
      setOpenArtifact(null)
      keepOverview(on)
    })
  }

  /** An empty tab of the browser, in the pane that asked for it. */
  const newTab = (pane?: string) => {
    const id = openWeb()
    if (pane) setLayout((l) => ({ root: paneOf(l.root, id) ? join(l.root, id, pane) : l.root, focus: pane }))
    setOpenArtifact(id)
  }
  /** Shows something beside the chat, in the tab it has or a new one. */
  const showTab = (id: string) => {
    setSheet(false)
    setTabbed((all) => (all.includes(id) ? all : [...all, id]))
    if (openArtifact || window.innerWidth < 1024) setOpenArtifact(id)
    else morph(() => setOpenArtifact(id))
  }
  showTabRef.current = showTab
  const outputs: View[] = [
    ...apps.map((a) => ({ id: `app.${a.id}`, label: a.name, icon: AppWindow })),
    ...given.filter((f) => lookOf(f.name)).map((f) => ({ id: `file.${f.id}`, label: f.name, icon: fileIcon(f.name) })),
    ...artifacts.filter((a) => a.view).map((a) => ({ id: a.id, label: a.title, icon: VIEW_ICON[a.view!] })),
  ].slice(-8).reverse().map((v, i) => ({ ...v, apart: i === 0, on: fronts.includes(v.id), open: () => showTab(v.id) }))
  const views: View[] = [
    { id: "overview", label: "Overview", icon: List, on: sheet || (wantsOverview && !openArtifact), open: toggleOverview },
    ...(canBrowse ? [{ id: "browser", label: "Browser", icon: Globe, count: browser.tabs.length, on: fronts.some(isWeb), open: () => (browser.tabs.length ? (setSheet(false), openArtifact || window.innerWidth < 1024 ? setOpenArtifact(browser.tabs.at(-1)!.id) : morph(() => setOpenArtifact(browser.tabs.at(-1)!.id))) : showBrowser()) }] : []),
    ...(inCanva.now ? [{ id: DESIGN, label: "Canva", icon: Palette, on: fronts.includes(DESIGN), open: () => showTab(DESIGN) }] : []),
    ...(commands.length || extras.features.includes("computer") ? [{ id: TERMINAL, label: "Terminal", icon: SquareTerminal, count: commands.length, on: fronts.includes(TERMINAL), open: () => showTab(TERMINAL) }] : []),
    ...outputs,
    ...(current && !one ? [{ id: "reset", label: "Reset layout", icon: RotateCcw, apart: true, act: true, open: () => morph(() => setLayout((l) => ({ root: reset(l.root), focus: "" }))) }] : []),
  ]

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

  const pickModel = (id: string) => {
    setModel(id)
    try {
      localStorage.setItem(CHAT_MODEL_KEY, id)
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
      if (!compact) {
        onStart?.(chat.id)
        window.history.replaceState(null, "", `${BASE}/c/${chat.id}`)
      }
      return chat.id
    },
    [chatId, model, boardId, compact, upsertChat, onStart],
  )

  async function makeMedia() {
    const text = input.trim()
    if (!text || kind === "chat" || starting) return
    const built = buildRequest(kind, models, text, boardId ?? null)
    if (!built) return
    setStarting(true)
    setInput("")
    toEnd()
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
    async (textArg?: string, instead?: ChatMessage, on?: boolean) => {
      const text = (textArg ?? input).trim()
      if (streaming) return
      const taken = on ? {} : take()
      if (!taken) return
      const { files: own, ...extra } = taken as NonNullable<ReturnType<typeof take>>
      const open = about && !own?.some((f) => f.kind === "image" && f.assetId === about.id) ? [{ kind: "image" as const, name: about.name || "Picture", assetId: about.id, url: about.url }] : []
      const going_ = [...open, ...(own ?? [])]
      const files = going_.length ? going_ : undefined
      // a message sent again keeps the files and skills it had
      const going = instead ? instead.files : files
      if (!text && !going?.length && !on) return
      const before = messagesRef.current
      const attached = extras.attached
      if (!instead && !on) {
        setInput("")
        clear()
      }
      setEditing(null)
      hold(on ? "reply" : "mine")
      let id = chatId
      const now = new Date().toISOString()
      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", content: text, files: going, skills: instead ? instead.skills : extra.skills?.map((s) => s.name), search: extra.search, createdAt: now }
      const replyId = `a-${Date.now()}`
      busyRef.current = true
      // the chat as this reply is written, here and for whoever opens the chat again meanwhile
      let all = messagesRef.current
      const put = (f: (m: ChatMessage[]) => ChatMessage[]) => {
        all = f(all)
        setMessages(f)
        if (id) tellWriting(id, all)
      }
      const start = () => {
        put((m) => [...(instead ? m.slice(0, m.findIndex((x) => x.id === instead.id)) : m), ...(on ? [] : [userMsg]), { id: replyId, role: "assistant", content: "", model, createdAt: now }])
        setStreaming(true)
      }
      if (emptyRef.current && !compact) morph(start)
      else start()
      const change = (id: string, f: (m: ChatMessage) => ChatMessage) => put((m) => m.map((x) => (x.id === id ? f(x) : x)))
      const out = writer((content) => change(replyId, (x) => ({ ...x, content })))
      const event = (e: ChatEvent) => {
        // its terminal is beside the chat while it works, unless something else is there or it was put away
        if ("step" in e && e.step.tool === "run" && e.step.command && !shownTerminal && !compact && window.innerWidth >= 1024) {
          shownTerminal = true
          setTimeout(() => !openRef.current && showTabRef.current(TERMINAL))
        }
        // the design it works on in Canva is beside the chat from the first step, until it is put away
        if ("step" in e && e.step.design && !shownDesign && !compact && window.innerWidth >= 1024) {
          shownDesign = true
          setTimeout(() => showTabRef.current(DESIGN))
        }
        // a finished file opens beside the chat when there is room, a PDF before anything else
        if ("made" in e && lookOf(e.made.name) && !compact && window.innerWidth >= 1024 && (!shownMade || /\.pdf$/i.test(e.made.name))) {
          shownMade = true
          setTimeout(() => openFile(e.made))
        }
        if ("app" in e && !compact && window.innerWidth >= 1024) setTimeout(() => showTabRef.current(`app.${e.app.id}`))
        change(replyId, (x) => ("app" in e ? { ...x, app: e.app } : "step" in e ? { ...x, steps: x.steps?.some((s) => s.id === e.step.id) ? x.steps.map((s) => (s.id === e.step.id ? e.step : s)) : [...(x.steps ?? []), e.step] } : "plan" in e ? { ...x, plan: e.plan } : "end" in e ? { ...x, end: e.end } : "made" in e ? { ...x, made: [...(x.made ?? []).filter((f) => f.name !== e.made.name), e.made] } : "ask" in e ? { ...x, asks: [...(x.asks ?? []), e.ask] } : "clip" in e ? { ...x, clips: [...(x.clips ?? []), e.clip] } : "asset" in e ? { ...x, assets: [...(x.assets ?? []), e.asset] } : x))
        // the Library and what was made here know about it straight away
        if ("asset" in e) {
          const made = asLibrary({ ...e.asset, source: "generated" })
          tell({ added: [made] })
          // a new version of the picture on show takes its place
          if (made.kind === "image") setPicture((p) => (p && made.from === p.id ? made : p))
        }
      }
      let shownMade = false
      let shownTerminal = false
      let shownDesign = false
      let saved = false
      try {
        if (!id) {
          id = await ensureChat()
          onChatCreated?.(id)
        }
        const controller = new AbortController()
        abortRef.current = controller
        beginWriting(id, all, () => controller.abort())
        const { title, reply } = await store.sendMessage(
          id,
          text,
          model,
          out.add,
          controller.signal,
          {
            ...pickChat(chatModels.find((m) => m.id === model), useMaker.getState().s),
            ...extra,
            media: mediaHere(id),
            ...(on ? { go: true, ...appsFor(extras.apps) } : instead ? { skills: undefined, replace: instead.saved ?? instead.id } : { files }),
          },
          {
            saved: (sid) => {
              saved = true
              change(userMsg.id, (x) => ({ ...x, saved: sid }))
            },
            event,
          },
        )
        if (controller.signal.aborted || reply) out.flush()
        await out.end()
        if (reply) change(replyId, () => ({ ...reply, id: replyId }))
        upsertChat({ id, title: title || (text || going?.[0]?.name || "New chat").slice(0, 60), model, boardId: boardId ?? null, updatedAt: new Date().toISOString() })
        loadMe()
      } catch (e) {
        out.flush()
        const message = e instanceof ArtError || e instanceof Error ? e.message : "The assistant couldn't answer. Try again."
        // never sent: the chat is as it was
        if (saved) put((m) => m.filter((x) => !(x.id === replyId && !x.content)))
        else {
          put(() => before)
          toEnd()
        }
        toast(message, "error")
        if (e instanceof ArtError && (e.code === "insufficient_credits" || e.code === "pro_required")) {
          loadMe()
          useApp.getState().openPlans(message)
        }
        if (!saved && !on) {
          if (instead) setEditing(text === instead.content ? null : { id: instead.id, text })
          else {
            setInput((cur) => cur || text)
            restore(attached)
          }
        }
      } finally {
        if (id) {
          endWriting(id)
          if (all.length) keepChat(id, { model, messages: all })
        }
        abortRef.current = null
        busyRef.current = false
        setStreaming(false)
        inputRef.current?.focus()
      }
    },
    [input, about, extras.attached, take, clear, restore, streaming, chatId, model, boardId, compact, chatModels, ensureChat, upsertChat, onChatCreated, openFile, toast, loadMe, hold, toEnd],
  )

  const stop = () => (abortRef.current ? abortRef.current.abort() : chatId && writingIn(chatId)?.stop())

  const go = () => send("", undefined, true)

  /** Yes or no to changes in apps, one after another. When none is left open, the assistant carries on by itself. */
  const answer = async (m: ChatMessage, list: { id: string; allow: boolean }[]) => {
    if (!chatId) return
    let asks = m.asks ?? []
    for (const { id, allow } of list) {
      try {
        const ask = await store.answerAsk(chatId, id, allow)
        asks = asks.map((a) => (a.id === id ? ask : a))
        const now = asks
        setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, asks: now } : x)))
      } catch (e) {
        toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error")
        return
      }
    }
    if (m.id === lastId && !asks.some((a) => a.state === "waiting") && asks.some((a) => a.state !== "no")) go()
  }

  // Files dropped anywhere on the chat. Counting enters and leaves keeps the cover still over the page's own parts.
  const depth = useRef(0)
  const dropping = (e: React.DragEvent) => extras.features.includes("files") && e.dataTransfer.types.includes("Files")
  const drop = {
    onDragEnter: (e: React.DragEvent) => {
      if (!dropping(e)) return
      depth.current += 1
      setOver(true)
    },
    onDragOver: (e: React.DragEvent) => {
      if (dropping(e)) e.preventDefault()
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!dropping(e)) return
      depth.current = Math.max(0, depth.current - 1)
      if (!depth.current) setOver(false)
    },
    onDrop: (e: React.DragEvent) => {
      if (!dropping(e)) return
      e.preventDefault()
      e.stopPropagation()
      depth.current = 0
      setOver(false)
      setKind("chat")
      extras.onAttach([...e.dataTransfer.files])
      inputRef.current?.focus()
    },
  }
  const layers = (
    <>
      {over && (
        <div className="fade pointer-events-none absolute inset-0 z-[70] grid place-items-center bg-black/75">
          <span className="font-display flex items-center gap-4 text-4xl text-ink"><Upload className="size-9 text-act" /> Drop your files</span>
        </div>
      )}
      <SkillsDialog open={dialog === "skills"} onClose={closeDialog} on={extras.skills} onSkill={extras.onSkill} />
      <AppsDialog open={dialog === "apps"} onClose={closeDialog} />
    </>
  )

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

  useClips(messages, setMessages, boardId, streaming)

  const again = useCallback((m: Making) => chatId && retry(chatId, m), [chatId])
  const reuse = useCallback((m: Making) => compose(m.kind, plain(m.prompt)), [compose])

  const empty = !loading && !lost && messages.length === 0 && made.length === 0
  emptyRef.current = empty

  // Replies and media in one order.
  const turns = useMemo(
    () =>
      [...messages.map((message) => ({ at: message.createdAt, message, making: undefined })), ...made.map((making) => ({ at: making.createdAt, message: undefined, making }))].sort((a, b) => a.at.localeCompare(b.at)),
    [messages, made],
  )
  const lastId = messages[messages.length - 1]?.id
  const prior = messages[messages.length - 2]
  const lastMine = prior?.role === "user" && (prior.saved || !prior.id.startsWith("u-")) ? prior : undefined

  const picked = useMemo(() => ({ chat: model, image: pickImage(models, settings)?.model.id, video: pickVideo(models, settings)?.model.id, audio: pickVoice(models, settings)?.model.id }), [model, models, settings])
  const pickFromWall = useCallback(
    (k: StudioKind, id: string) => {
      if (k === "chat") {
        setModel(id)
        try {
          localStorage.setItem(CHAT_MODEL_KEY, id)
        } catch {}
      } else setMaker(k === "image" ? { imageModel: id } : k === "video" ? videoModelChange(models, useMaker.getState().s, id, useApp.getState().me?.credits?.left) : { voiceModel: id })
      setKind(k)
      inputRef.current?.focus()
    },
    [setMaker, models],
  )
  /** A card of the home screen: its prompt in the box, its subject selected so typing replaces it. */
  const [design, setDesign] = useState<Design>()
  const pickDesign = (d: Design) => {
    const refs = d.film ? 0 : useMaterials.getState().refs.length
    const was = useMaker.getState().s.place
    if (d.place) setMaker({ place: d.place })
    else setMaker({ ...(design?.place && design.place === was && { place: "" }), ...(d.shape && !refs && { imageAspect: d.shape }) })
    setDesign(d)
    setKind(d.film ? "video" : "image")
    setInput(promptOf(d, refs))
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(0, subjectOf(d, refs).length)
      inputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" })
    })
  }
  const panel = usePresence(compact ? openArtifact : null)
  const drawer = usePresence(sheet)
  const title = useApp((s) => s.chats.find((c) => c.id === chatId)?.title) ?? "New chat"
  const { pictures, sentFiles, media, sources } = useMemo(() => {
    const files = new Map<string, NonNullable<ChatMessage["files"]>[number]>()
    const pages = new Map<string, Source>()
    for (const m of messages) {
      for (const f of m.files ?? []) files.set(`${f.kind} ${f.name}`, f)
      for (const s of m.steps ?? []) if (s.url && s.state === "done") pages.set(s.url, { url: s.url, title: s.text })
    }
    const media: (AssetRef & { prompt?: string })[] = [...messages.flatMap((m) => m.assets ?? []), ...made.flatMap((m) => m.assets.map((a) => ({ ...a, prompt: m.prompt })))]
    const sent = messages.flatMap((m) => (m.files ?? []).flatMap((f) => (f.kind === "image" && f.assetId && f.url ? [asLibrary({ id: f.assetId, kind: "image", url: f.url, name: f.name, createdAt: m.createdAt })] : [])))
    const pictures = [...sent, ...media.filter((a) => a.kind === "image").map(asLibrary)]
    return { pictures, sentFiles: [...files.values()], media: media.reverse(), sources: [...pages.values()] }
  }, [messages, made])
  /** what is drawn beside the chat; inside a board it stays while it slides away */
  const openId = current ? openArtifact : compact ? panel.shown : null
  const seenTab = current ?? (openId ? tabs.find((t) => t.id === tabOf(openId))?.id : undefined)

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
      extras={about ? { ...extras, attached: [{ id: about.id, name: about.name || "Picture", preview: about.thumb ?? about.url, about: true, files: [] }, ...extras.attached.filter((a) => a.id !== about.id)], onDetach: (id) => (id === about.id ? setAsideId(id) : extras.onDetach(id)) } : extras}
      ideas={empty && !compact}
      inputRef={inputRef}
    />
  )

  const toggles = (big?: boolean) => <Toggles big={big} views={empty ? undefined : views} panel={Boolean(openArtifact)} onPanel={canPanel ? togglePanel : undefined} />

  /** What a tab shows. */
  const content = (tab: string) => {
    const app = apps.find((a) => `app.${a.id}` === tab)
    return (
      <ArtifactPanel
        openId={tab === seenTab ? openId! : (spots.current[tab] ?? tab)}
        left={left.current}
        browser={canBrowse ? browser : undefined}
        onPart={extras.features.includes("files") ? pickPart : undefined}
        onWeb={(url) => (canBrowse ? showBrowser(url) : window.open(url, "_blank", "noopener"))}
        made={given.find((f) => `file.${f.id}` === tab)}
        app={app && appProps(app)}
        picture={
          tab === PICTURE && picture
            ? {
                asset: picture,
                trail: family(picture, pictures),
                onShow: setPicture,
                onMade: (what, a) => {
                  if (chatId) note(chatId, what, [a])
                  setPicture((p) => (p?.id === a.from ? a : p))
                },
              }
            : undefined
        }
        design={tab === DESIGN ? inCanva : undefined}
        terminal={tab === TERMINAL ? commands : undefined}
        onRun={onRun}
        artifacts={artifacts}
        onOpen={setOpenArtifact}
        edits={edits}
        onEdit={edit}
        onFix={(a, error) => {
          if (one) setOpenArtifact(null)
          const mine = a.files?.filter((f) => edits[f.key] !== undefined) ?? []
          if (a.files) {
            const changed = mine.length ? `\n\nI changed these files:\n\n${mine.map((f) => `\`\`\`${f.lang} ${a.folder}/${f.path}\n${edits[f.key]}\n\`\`\``).join("\n\n")}` : ""
            return compose("chat", `${a.title} fails with this error. Fix it and send the files that change, each one whole:\n\n${error}${changed}`)
          }
          const changed = edits[a.id] !== undefined ? `\n\nThis is the version I'm running:\n\n\`\`\`${a.lang}\n${edits[a.id]}\n\`\`\`` : ""
          compose("chat", `${a.title} fails with this error. Fix it and send the whole file again:\n\n${error}${changed}`)
        }}
      />
    )
  }
  const dock = (chat: React.ReactNode) => (
    <Dock
      layout={settled}
      tabs={tabs}
      at={seenTab}
      contents={Object.fromEntries((current ? fronts : seenTab ? [seenTab] : []).map((id) => [id, content(id)]))}
      one={one}
      sheet={compact}
      leaving={panel.leaving}
      header={!empty}
      toggles={toggles()}
      onOpen={openTabNow}
      onCloseTab={closeTab}
      onClose={closeArtifact}
      onNew={canBrowse ? newTab : undefined}
      onOrder={(ids) => setLayout((l) => ({ ...l, root: order(l.root, ids) }))}
      onMove={(root, id) => {
        setLayout((l) => ({ root, focus: paneOf(root, id)?.id ?? l.focus }))
        if (id !== CHAT) bring(id)
      }}
      onResize={(id, ratio) => setLayout((l) => ({ ...l, root: resize(l.root, id, ratio) }))}
    >
      {chat}
    </Dock>
  )

  if (empty && !compact)
    return (
      <div className="relative flex h-full" onClick={followHere} {...drop}>
      {layers}
      {dock(
      <div className="relative h-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden scroll-thin [scrollbar-width:none]" data-kind={kind}>
        <Stage kind={kind} className="h-[min(74vh,720px)]" />
        <div className="pointer-events-none relative mx-auto max-w-4xl px-4 pb-20 pt-[clamp(140px,30vh,320px)] sm:px-6 [&>*]:pointer-events-auto">
          <h1 key={kind} data-snow="title" className="rise font-display pb-7 text-5xl sm:text-7xl">
            {KIND[kind].title}
          </h1>
          {composer}
          {(kind === "image" || kind === "video") && (
            <div key={`ideas-${kind}`} className="fade relative z-[2] mt-10 [mask-image:linear-gradient(to_right,transparent,#000_7%,#000_93%,transparent)]">
              <Designs only={kind === "video" ? "Animate" : undefined} picked={design && input.endsWith(`, ${design.look}.`) ? design.id : undefined} onPick={pickDesign} />
            </div>
          )}
          <div className="relative z-[2]">
            <Recent />
            {models && models.chat.length > 0 && <ModelWall models={models} kind={kind} picked={picked} onKind={(k) => (setKind(k), inputRef.current?.focus(), inputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }))} onPick={pickFromWall} />}
          </div>
        </div>
      </div>,
      )}
      </div>
    )

  const options = pickChat(chosen, settings)
  const overview = (over?: boolean) => (
    <Overview
      model={chosen?.label}
      effort={options.effort && (EFFORT[options.effort] ?? options.effort)}
      thinking={options.thinking}
      onModel={() => {
        setSheet(false)
        setKind("chat")
        // the picker is the message box's own
        requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".vt-composer [aria-haspopup=dialog][aria-label^='Model']")?.click())
      }}
      extras={extras}
      files={sentFiles}
      artifacts={artifacts}
      edits={edits}
      runs={runs}
      given={given}
      media={media}
      sources={sources}
      onOpen={(id) => {
        setSheet(false)
        if (over) setOpenArtifact(id)
        else morph(() => setOpenArtifact(id))
      }}
      onView={(a) => {
        setSheet(false)
        viewPicture(a)
      }}
      onSource={(url) => {
        setSheet(false)
        if (canBrowse) showBrowser(url)
        else window.open(url, "_blank", "noopener")
      }}
      toggles={toggles()}
      sheet={over}
      leaving={drawer.leaving}
      onClose={over ? closeSheet : toggleOverview}
    />
  )

  return (
    <div className="relative flex h-full" onClick={followHere} {...drop}>
      {layers}
      {dock(
      <div className="flex min-w-0 flex-1 flex-col">
        {!compact && (
          <header className={`${TOP} max-md:hidden`}>
            <ChatName title={title} />
            {/* they move to whatever is beside the chat, so they never leave the corner */}
            <span className={(current ? corner(drawn) !== CHAT : wantsOverview) ? "contents lg:hidden" : "contents"}>{toggles()}</span>
          </header>
        )}
        {!compact && bar && createPortal(toggles(true), bar)}
        <div ref={scroll} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto scroll-thin">
          <div ref={body} className={`mx-auto w-full ${compact ? "px-4 py-4" : "max-w-3xl px-4 py-8 sm:px-6"}`}>
            {lost && !messages.length && (
              <div role="alert" className="grid justify-items-center gap-4 py-24 text-center">
                <p className="text-[15px] text-ink">{lost}</p>
                <button type="button" className="btn-ghost" onClick={() => setTries((n) => n + 1)}>
                  <RefreshCw className="size-4" /> Try again
                </button>
              </div>
            )}
            {loading && <Opening />}
            {turns.map(({ message: m, making }) =>
              making ? (
                <MediaTurn key={making.id} fresh={making.createdAt > opened} making={making} onRetry={again} onReuse={reuse} onAdd={onAddAssets} onView={viewPicture} />
              ) : m!.role === "user" ? (
                <div key={m!.id} data-turn="mine" className={`group/mine mb-6 flex flex-col items-end ${m!.createdAt > opened ? "rise" : ""}`}>
                  <Sent files={m!.files} skills={m!.skills} search={m!.search} onView={viewPicture} />
                  {editing?.id === m!.id ? (
                    <form
                      className="composer w-full rounded-3xl bg-black p-2.5"
                      onSubmit={(e) => {
                        e.preventDefault()
                        send(editing!.text, m!)
                      }}
                    >
                      <textarea
                        autoFocus
                        value={editing!.text}
                        maxLength={40_000}
                        aria-label="Your message"
                        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                        onChange={(e) => setEditing({ id: m!.id, text: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditing(null)
                          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault()
                            send(editing!.text, m!)
                          }
                        }}
                        className="block max-h-[300px] min-h-14 w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-6 text-ink [field-sizing:content] scroll-thin"
                      />
                      <div className="mt-1.5 flex justify-end gap-2">
                        <button type="button" className="btn-ghost !h-9" onClick={() => setEditing(null)}>Cancel</button>
                        <button type="submit" className="btn-primary !h-9" disabled={!editing!.text.trim() && !m!.files?.length}>Send</button>
                      </div>
                    </form>
                  ) : (
                    m!.content && <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-paper-3 px-4 py-2.5 text-[15px] leading-6 text-ink">{m!.content}</div>
                  )}
                  {canEdit && editing?.id !== m!.id && (
                    // its place is kept while a reply is written, or the text would jump when it ends
                    <span className={`${streaming || !(m!.saved || !m!.id.startsWith("u-")) ? "invisible" : ""} mt-1 flex opacity-0 transition-opacity focus-within:opacity-100 group-hover/mine:opacity-100 pointer-coarse:opacity-100`}>
                      {m!.content && <CopyButton text={m!.content} />}
                      <button className="icon-btn !size-7" aria-label="Edit" title="Edit" onClick={() => setEditing({ id: m!.id, text: m!.content })}>
                        <Pencil className="size-3.5" />
                      </button>
                    </span>
                  )}
                </div>
              ) : (
                <div key={m!.id} data-turn="reply" className="group mb-10">
                  <Told m={m!} steps={workOf(m!)} live={streaming && m!.id === lastId}>
                    {(text) => <Markdown text={m!.assets?.length ? withoutNumbers(text) : text} renderPrompt={promptCard} onOpen={showCode} folders={folders} />}
                  </Told>
                  {m!.app && <AppCard {...appProps(m!.app)} onOpen={() => showTab(`app.${m!.app!.id}`)} />}
                  {m!.made?.length ? <FileCards files={m!.made} onOpen={openFile} /> : null}
                  {m!.assets?.length ? (
                    <div className="my-3 flex flex-wrap gap-3">
                      {m!.assets.map((a) => (
                        <div key={a.id} className="h-64 max-w-full" style={{ aspectRatio: a.width && a.height ? `${a.width} / ${a.height}` : "1 / 1" }}>
                          <MediaCard asset={a} fill onOpen={() => viewPicture(a)} onEdit={a.url.startsWith("idb:") ? undefined : () => viewPicture(a)} />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {m!.clips?.map((c) => <ClipComing key={c.id} clip={c} />)}
                  {m!.asks?.length && !(streaming && m!.id === lastId) ? <Asks asks={m!.asks} onAnswer={(list) => answer(m!, list)} /> : null}
                  {m!.end && m!.id === lastId && !streaming && !m!.asks?.some((a) => a.state === "waiting") && (
                    <p className="my-3 flex flex-wrap items-center gap-3 text-[14.5px]">
                      {m!.end === "credits" ? "Your credits ran out before this was finished." : "This isn't finished yet."}
                      <button type="button" className="btn-ghost !h-9" onClick={() => (m!.end === "credits" ? useApp.getState().openPlans() : go())}>
                        {m!.end === "credits" ? "See plans" : "Continue"}
                      </button>
                    </p>
                  )}
                  {m!.content && !(streaming && m!.id === lastId) && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <CopyButton text={m!.content} />
                      {m!.content.length > 400 && !m!.content.includes("```") && (
                        <button className="icon-btn !size-7" aria-label="Open as a document" title="Open as a document" onClick={() => openReply(m!.id)}>
                          <FileText className="size-3.5" />
                        </button>
                      )}
                      {canEdit && m!.id === lastId && lastMine && (
                        <button className="icon-btn !size-7" aria-label="Try again" title="Try again" onClick={() => send(lastMine.content, lastMine)}>
                          <RefreshCw className="size-3.5" />
                        </button>
                      )}
                      {m!.model && <span className="text-[12.5px] text-[var(--faint)]">{chatModels.find((x) => x.id === m!.model)?.label ?? m!.model}</span>}
                    </div>
                  )}
                </div>
              ),
            )}
            <div ref={room} aria-hidden />
          </div>
        </div>
        <div className={`relative ${compact ? "p-2.5 pt-1" : "mx-auto w-full max-w-3xl px-3 pb-3 pt-1 sm:px-6 sm:pb-5"}`}>
          {below && (
            <button type="button" onClick={toEnd} aria-label="Go to the end" title="Go to the end" className="fade absolute -top-12 left-1/2 z-10 grid size-9 -translate-x-1/2 place-items-center rounded-full border border-[var(--line-strong)] bg-paper-3 text-ink shadow-lg transition-colors hover:bg-paper-2">
              <ArrowDown className="size-4" />
            </button>
          )}
          {composer}
        </div>
      </div>,
      )}
      {!compact && wantsOverview && !openArtifact && <div className="contents max-lg:hidden">{overview()}</div>}
      {!compact && drawer.shown && overview(true)}
    </div>
  )
}

/** What was made in this chat by the Image, Video and Voice tabs, oldest first: the assistant can work on it too. */
const mediaHere = (chatId: string) => {
  const ids = [...(useMaking.getState().chats[chatId] ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).flatMap((m) => m.assets.filter((a) => !a.url.startsWith("idb:")).map((a) => a.id))
  return ids.length ? ids.slice(-60) : undefined
}

/** What was still going when its reply ended was stopped. */
const ended = <S extends Pick<LogStep, "state" | "detail">>(s: S): S => (s.state === "run" ? { ...s, state: "failed", detail: "Stopped" } : s)

/** A reply: its words, and between them the work that was done there. */
function Told({ m, steps, live, children }: { m: ChatMessage; steps: LogStep[]; live: boolean; children: (text: string) => React.ReactNode }) {
  const { pieces: parts, rest } = pieces(m.content, steps)
  const waiting = Boolean(m.asks?.some((a) => a.state === "waiting"))
  // nothing was done yet, or nothing but plans
  if (!parts.length) parts.push({ text: "", steps: [] })
  const going = live && Boolean(rest.trim()) && !steps.some((s) => s.state === "run")
  return (
    <>
      {parts.map((p, i) => {
        const last = i === parts.length - 1
        return (
          <Fragment key={i}>
            {p.text.trim() && children(p.text)}
            <Work steps={p.steps} plan={last ? m.plan : undefined} live={live && last} since={m.createdAt} writing={Boolean(rest.trim())} waiting={last && waiting} />
          </Fragment>
        )
      })}
      {rest.trim() && children(rest)}
      {going && <Going since={m.createdAt} />}
    </>
  )
}

/** The person's newest pictures and clips. */
const Recent = memo(function Recent() {
  const [all] = useKept<LibraryAsset[]>(assetsKey(), () => store.listAssets(), undefined, firstAssets())
  const assets = useMemo(() => (all ?? []).filter((x) => x.kind !== "audio").slice(0, 10), [all])
  if (assets.length === 0) return null
  return (
    <section aria-labelledby="recent" className="fade mt-14">
      <h2 id="recent" className="font-display text-3xl">
        Recent
      </h2>
      <div className="-mx-4 mt-5 flex gap-3 overflow-x-auto px-4 pb-3 scroll-thin sm:-mx-6 sm:px-6">
        {assets.map((a) => (
          <div key={a.id} className="h-52 shrink-0" style={{ aspectRatio: a.width && a.height ? `${a.width} / ${a.height}` : "16 / 9" }}>
            <MediaCard asset={a} fill onOpen={() => useViewer.getState().open(a, [a])} />
          </div>
        ))}
      </div>
    </section>
  )
})

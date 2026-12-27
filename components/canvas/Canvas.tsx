"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type Viewport } from "@xyflow/react"
import { ArrowLeft, AudioLines, Check, Clapperboard, CloudOff, FileDown, Image as ImageIcon, Loader2, MessageSquare, NotebookPen, Redo2, Sparkles, Undo2, Upload } from "lucide-react"
import { FRAME, type AssetRef, type NodeKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { addFiles, pollVideos } from "@/lib/generate"
import { KIND_COLOR, makeNode, nodeForAsset } from "@/lib/nodes"
import { useBoard } from "@/lib/useBoard"
import { store } from "@/lib/store"
import { ChatView } from "@/components/chat/ChatView"
import { morph } from "@/lib/motion"
import { Resizer } from "@/components/ui/Resizer"
import { KindArt } from "@/components/ui/KindArt"
import { Inspector } from "./Inspector"
import { nodeTypes } from "./nodes"
import { Close } from "@/components/ui/Close"

const PALETTE: { kind: NodeKind; label: string; key: string; icon: typeof ImageIcon }[] = [
  { kind: "prompt", label: "Prompt", key: "P", icon: Sparkles },
  { kind: "image", label: "Image", key: "I", icon: ImageIcon },
  { kind: "video", label: "Video", key: "V", icon: Clapperboard },
  { kind: "audio", label: "Voice", key: "A", icon: AudioLines },
  { kind: "note", label: "Note", key: "N", icon: NotebookPen },
  { kind: "export", label: "Export", key: "E", icon: FileDown },
]

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))

export function Canvas({ boardId }: { boardId: string }) {
  return (
    <ReactFlowProvider>
      <Board boardId={boardId} />
    </ReactFlowProvider>
  )
}

function Board({ boardId }: { boardId: string }) {
  const s = useBoard()
  const { toast } = useApp()
  const flow = useReactFlow()
  const wrapRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; flow: { x: number; y: number } } | null>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatId, setChatId] = useState<string | undefined>()
  const [dragOver, setDragOver] = useState(false)
  const reduceMotion = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, [])

  useEffect(() => {
    s.load(boardId)
    return () => useBoard.getState().reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId])

  // Surface a reload after a conflict.
  useEffect(() => {
    if (s.error && s.nodes.length > 0) toast(s.error, "info")
  }, [s.error, s.nodes.length, toast])

  // Video jobs on this board: check every 5 s.
  useEffect(() => {
    const t = setInterval(pollVideos, 5000)
    return () => clearInterval(t)
  }, [])

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (useBoard.getState().save !== "saved") e.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [])

  // The board's latest assistant chat, if any.
  useEffect(() => {
    if (!chatOpen || chatId) return
    store.listChats({ boardId }).then((c) => c[0] && setChatId(c[0].id)).catch(() => undefined)
  }, [chatOpen, chatId, boardId])

  const center = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return flow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
  }, [flow])

  const add = useCallback(
    (kind: NodeKind, at?: { x: number; y: number }) => {
      const p = at ?? center()
      const f = FRAME[kind]
      // a little offset when several are added at the centre, so they don't stack exactly
      const jitter = at ? 0 : (useBoard.getState().nodes.length % 5) * 24
      s.addNode(kind, { x: p.x - f.width / 2 + jitter, y: p.y - f.height / 2 + jitter })
    },
    [center, s],
  )

  // Keyboard: P I V A N E add nodes, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+D duplicate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) useBoard.getState().redo()
        else useBoard.getState().undo()
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault()
        useBoard.getState().redo()
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault()
        useBoard.getState().duplicateSelected()
      } else if (!mod && !e.altKey) {
        const item = PALETTE.find((p) => p.key.toLowerCase() === e.key.toLowerCase())
        if (item) add(item.kind)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [add])

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) addFiles(files, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
  }

  // Paste images straight onto the board.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) {
        e.preventDefault()
        addFiles(files, center())
      }
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [center])

  const addPromptFromChat = useCallback(
    (text: string) => {
      const p = center()
      useBoard.getState().addNode("prompt", { x: p.x - 140, y: p.y - 88 }, { text })
      toast("Added to the board.", "ok")
    },
    [center, toast],
  )

  const addAssetsFromChat = useCallback(
    (assets: AssetRef[], prompt: string) => {
      const p = center()
      let y = p.y - 160
      const nodes = assets.map((asset) => {
        const node = nodeForAsset(asset, { x: p.x - 150, y }, prompt)
        y += node.height + 32
        return node
      })
      useBoard.getState().checkpoint()
      useBoard.getState().addNodes(nodes)
      toast("Added to the board.", "ok")
    },
    [center, toast],
  )

  const working = new Set(s.nodes.filter((n) => n.data.status === "working").map((n) => n.id))
  // each wire carries its source's colour
  const colorOf = new Map(s.nodes.map((n) => [n.id, KIND_COLOR[n.type as NodeKind]]))
  const edges = s.edges.map((e) => ({ ...e, animated: working.has(e.target) && !reduceMotion, style: { stroke: e.selected ? "#5aa9ff" : colorOf.get(e.source), strokeWidth: working.has(e.target) ? 3 : 2 } }))

  if (!s.loaded) {
    return (
      <div className="grid h-full place-items-center text-sm text-[var(--faint)]">
        <span className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" /> Opening the board
        </span>
      </div>
    )
  }
  if (s.error && s.nodes.length === 0 && !s.boardId) {
    return (
      <div className="grid h-full place-items-center px-6 text-center">
        <div>
          <p className="text-[15px] text-ink/85">{s.error}</p>
          <Link href="/boards" className="btn-ghost mt-5">
            Back to boards
          </Link>
        </div>
      </div>
    )
  }

  const selected = s.nodes.filter((n) => n.selected)

  return (
    <div className="flex h-full">
      <div
        ref={wrapRef}
        className="relative min-w-0 flex-1"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault()
            setDragOver(true)
          }
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
        onDrop={onDrop}
      >
        <ReactFlow
          nodes={s.nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={s.onNodesChange}
          onEdgesChange={s.onEdgesChange}
          onConnect={s.connect}
          onNodeDragStart={() => s.checkpoint()}
          defaultViewport={s.viewport}
          onMoveEnd={(_, v: Viewport) => s.setViewport(v)}
          onPaneContextMenu={(e) => {
            e.preventDefault()
            setMenu({ x: e.clientX, y: e.clientY, flow: flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
          }}
          onPaneClick={() => setMenu(null)}
          defaultEdgeOptions={{ type: "default", animated: false }}
          connectionRadius={28}
          minZoom={0.08}
          maxZoom={3}
          panActivationKeyCode="Space"
          deleteKeyCode={["Delete", "Backspace"]}
          multiSelectionKeyCode={["Shift", "Meta", "Control"]}
          selectionKeyCode="Shift"
          onlyRenderVisibleElements
          proOptions={{ hideAttribution: true }}
          fitView={s.nodes.length > 0 && s.viewport.x === 0 && s.viewport.y === 0 && s.viewport.zoom === 1}
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          className={dragOver ? "outline outline-2 -outline-offset-8 outline-blue" : ""}
        >
          <Background variant={BackgroundVariant.Dots} gap={28} size={2} color="rgba(255,255,255,0.13)" />
          <MiniMap pannable zoomable nodeStrokeWidth={0} nodeBorderRadius={6} nodeColor={(n) => KIND_COLOR[n.type as NodeKind] ?? "#f7f7f7"} position="bottom-right" style={{ width: 168, height: 112 }} className="max-md:hidden" />
          <Controls position="bottom-left" showInteractive={false} fitViewOptions={{ padding: 0.25, duration: reduceMotion ? 0 : 300 }} style={{ marginLeft: 72 }} />
        </ReactFlow>

        <TopBar onToggleChat={() => morph(() => setChatOpen((o) => !o))} chatOpen={chatOpen} onUpload={() => fileRef.current?.click()} />

        {/* Palette */}
        <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5 rounded-2xl bg-paper-2 p-1.5 shadow-[var(--lift-high)]" role="toolbar" aria-label="Add to board">
          {PALETTE.map((p) => (
            <button key={p.kind} onClick={() => add(p.kind)} data-kind={p.kind} className="group relative grid size-10 place-items-center rounded-xl text-(--kind) transition-[background-color,transform] hover:bg-ink/10 active:scale-90" aria-label={`Add ${p.label} (${p.key})`}>
              <p.icon className="size-[19px]" />
              <span className="pointer-events-none absolute left-full ml-2 whitespace-nowrap rounded-lg bg-paper-2 px-2 py-1 text-[11.5px] text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {p.label} <span className="font-mono text-[var(--faint)]">{p.key}</span>
              </span>
            </button>
          ))}
          <div className="mx-2 my-1 h-px bg-[var(--line)]" />
          <button onClick={() => fileRef.current?.click()} className="grid size-10 place-items-center rounded-xl text-ink/75 transition-[background-color,transform] hover:bg-ink/10 hover:text-ink active:scale-90" aria-label="Upload files" title="Upload (or drop files on the board)">
            <Upload className="size-[18px]" />
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          accept="image/*,video/mp4,video/webm,video/quicktime,audio/*"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            if (files.length) addFiles(files, center())
            e.target.value = ""
          }}
        />

        {s.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="rise text-center">
              <KindArt kind="board" className="mx-auto aspect-[16/10] w-[min(340px,60vw)] rounded-3xl" />
              <p className="font-display mt-6 text-3xl">Start with an idea</p>
              <div className="pointer-events-auto mt-6 flex flex-wrap justify-center gap-2">
                <button
                  className="btn-primary"
                  onClick={() => {
                    const p = center()
                    const prompt = makeNode("prompt", { x: p.x - 330, y: p.y - 88 }, { text: "" })
                    const image = makeNode("image", { x: p.x + 30, y: p.y - 200 })
                    useBoard.getState().addNodes([{ ...prompt }, image], [{ id: `e-${prompt.id}`, source: prompt.id, target: image.id }])
                  }}
                >
                  <Sparkles className="size-4" /> Prompt and image
                </button>
                <button className="btn-ghost !h-10" onClick={() => morph(() => setChatOpen(true))}>
                  <MessageSquare className="size-4" /> Chat
                </button>
              </div>
            </div>
          </div>
        )}

        {menu && (
          <div className="menu pop fixed z-50 w-48" style={{ left: menu.x, top: menu.y }} role="menu">
            {PALETTE.map((p) => (
              <button
                key={p.kind}
                data-kind={p.kind}
                onClick={() => {
                  add(p.kind, { x: menu.flow.x + FRAME[p.kind].width / 2, y: menu.flow.y + FRAME[p.kind].height / 2 })
                  setMenu(null)
                }}
                className="menu-item"
              >
                <p.icon className="size-4 text-(--kind)" /> {p.label}
                <span className="ml-auto font-mono text-[11px] text-[var(--faint)]">{p.key}</span>
              </button>
            ))}
          </div>
        )}

        {selected.length === 1 && <Inspector node={selected[0]} />}
      </div>

      {chatOpen && (
        <aside className="vt-panel flex w-[clamp(320px,var(--w-board-chat,420px),60%)] shrink-0 flex-col bg-paper-2 md:relative max-md:fixed max-md:inset-0 max-md:z-50 max-md:w-full">
          <Resizer name="board-chat" label="Chat width" side="left" min={320} onShut={() => morph(() => setChatOpen(false))} className="max-md:hidden" />
          <div className="flex h-12 shrink-0 items-center justify-between px-4">
            <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
              <MessageSquare className="size-4" /> Chat
            </span>
            <div className="flex items-center">
              {chatId && (
                <button className="btn-ghost !h-7 !px-2.5 !text-[11.5px]" onClick={() => setChatId(undefined)}>
                  New
                </button>
              )}
              <Close small label="Close chat" onClick={() => morph(() => setChatOpen(false))} />
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <ChatView key={chatId ?? "new"} chatId={chatId} boardId={boardId} compact onAddPrompt={addPromptFromChat} onAddAssets={addAssetsFromChat} onChatCreated={setChatId} />
          </div>
        </aside>
      )}
    </div>
  )
}

function TopBar({ onToggleChat, chatOpen, onUpload }: { onToggleChat: () => void; chatOpen: boolean; onUpload: () => void }) {
  const title = useBoard((s) => s.title)
  const save = useBoard((s) => s.save)
  const canUndo = useBoard((s) => s.past.length > 0)
  const canRedo = useBoard((s) => s.future.length > 0)
  const credits = useApp((s) => s.me?.credits)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-3">
      <div className="pointer-events-auto flex h-11 items-center gap-1 rounded-2xl bg-paper-2 pl-1.5 pr-3 shadow-[var(--lift)]">
        <Link href="/boards" className="icon-btn" aria-label="All boards">
          <ArrowLeft className="size-4" />
        </Link>
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              setEditing(false)
              const t = draft.trim()
              if (t && t !== title) useBoard.getState().setTitle(t.slice(0, 120))
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur()
              if (e.key === "Escape") {
                setDraft(title)
                setEditing(false)
              }
            }}
            className="field h-8 w-56 text-[14px]"
            aria-label="Board name"
          />
        ) : (
          <button
            onClick={() => {
              setDraft(title)
              setEditing(true)
            }}
            className="max-w-[260px] truncate max-md:max-w-[110px] rounded-lg px-2 py-1 text-[14px] font-medium text-ink hover:bg-ink/[0.05]"
            title="Rename"
          >
            {title}
          </button>
        )}
        <span className="ml-1 flex items-center gap-1 text-[12px] text-[var(--faint)] max-md:sr-only" aria-live="polite">
          {save === "saving" && <Loader2 className="size-3 animate-spin" />}
          {save === "saved" && <Check className="size-3" />}
          {save === "error" && <CloudOff className="size-3" />}
          {save === "saved" ? "Saved" : save === "saving" ? "Saving" : save === "dirty" ? "Edited" : "Not saved, trying again"}
        </span>
        <div className="mx-1 h-5 w-px bg-[var(--line)]" />
        <button className="icon-btn" onClick={() => useBoard.getState().undo()} disabled={!canUndo} aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)">
          <Undo2 className="size-4" />
        </button>
        <button className="icon-btn" onClick={() => useBoard.getState().redo()} disabled={!canRedo} aria-label="Redo (Ctrl+Shift+Z)" title="Redo (Ctrl+Shift+Z)">
          <Redo2 className="size-4" />
        </button>
      </div>
      <div className="pointer-events-auto flex h-11 items-center gap-2 rounded-2xl bg-paper-2 px-2 shadow-[var(--lift)]">
        {credits && store.mode === "remote" && (
          <span className="px-2 text-[12.5px] text-[var(--muted)] max-md:hidden" title="AI credits left this month">
            {credits.left} credits
          </span>
        )}
        <button className="btn-ghost !h-8 max-md:hidden" onClick={onUpload}>
          <Upload className="size-3.5" /> Upload
        </button>
        <button className={`chip !h-8 ${chatOpen ? "chip-active" : ""}`} onClick={onToggleChat} aria-pressed={chatOpen}>
          <MessageSquare className="size-3.5" /> Chat
        </button>
      </div>
    </div>
  )
}

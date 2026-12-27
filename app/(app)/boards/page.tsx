"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { store, type BoardSummary } from "@/lib/store"
import { Empty, KindArt } from "@/components/ui/KindArt"

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

export default function BoardsPage() {
  const router = useRouter()
  const toast = useApp((s) => s.toast)
  const [boards, setBoards] = useState<BoardSummary[] | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    store.listBoards().then(setBoards).catch((e) => {
      setBoards([])
      toast(e instanceof Error ? e.message : "Couldn't load your boards.", "error")
    })
  }, [toast])

  async function create() {
    setCreating(true)
    try {
      const b = await store.createBoard("Untitled board")
      router.push(`/b/${b.id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't make a board.", "error")
      setCreating(false)
    }
  }

  async function remove(b: BoardSummary) {
    if (!confirm(`Delete "${b.title}"? The board is deleted; its files stay in your Library.`)) return
    try {
      await store.deleteBoard(b.id)
      setBoards((cur) => cur?.filter((x) => x.id !== b.id) ?? null)
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete the board.", "error")
    }
  }

  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-5xl text-(--kind) sm:text-6xl">Boards</h1>
          <button className="btn-primary" onClick={create} disabled={creating}>
            {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} New board
          </button>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards === null &&
            [0, 1].map((i) => <div key={i} className="aspect-[16/10] animate-pulse rounded-3xl bg-paper-3 motion-reduce:animate-none" />)}
          {boards?.map((b) => (
            <div key={b.id} className="group relative">
              <Link href={`/b/${b.id}`} className="block overflow-hidden rounded-3xl bg-paper-2 transition-colors hover:bg-paper-3">
                <div className="relative aspect-[16/10] overflow-hidden bg-paper-3">
                  {b.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <KindArt kind="board" className="h-full w-full" />
                  )}
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <p className="truncate text-[15px] font-medium text-ink">{b.title}</p>
                  <span className="shrink-0 pl-3 text-[12.5px] text-[var(--faint)]">{ago(b.updatedAt)}</span>
                </div>
              </Link>
              <button onClick={() => remove(b)} className="icon-btn absolute right-3 top-3 !bg-black/65 !text-white opacity-0 transition-opacity hover:!bg-black/85 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" aria-label={`Delete ${b.title}`}>
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
        {boards?.length === 0 && <Empty kind="board" title="No boards yet" />}
      </div>
    </div>
  )
}

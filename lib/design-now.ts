"use client"

/**
 * The design in the person's Canva that a chat works on, as it looks after every change, saved or not. Canva doesn't let its
 * editor open inside other sites, so each version is a picture of the design (GET /api/art/apps/design), kept only while the page is open.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { store, type Ask, type ChatMessage, type Step } from "@/lib/store"

export interface Version {
  key: string
  id: string
  image: string
  title?: string
  pages: number
  page: number
  /** it has changes that aren't saved yet */
  draft: boolean
  /** what was done, in a few words */
  what?: string
}

/** Where the design stands: what to show, what changes it when it changes, and what is being done to it. */
export function designOf(messages: Pick<ChatMessage, "steps" | "asks">[]): { id?: string; draft?: string; key: string; what?: string; doing?: Step } | null {
  const steps = messages.flatMap((m) => m.steps ?? []).filter((s) => s.design)
  if (!steps.length) return null
  const last = steps.at(-1)!
  const at = steps.findLast((s) => s.state === "done" && s.design!.id)
  const doing = last.state === "run" ? last : undefined
  if (!at) return { key: "", doing }
  const ended = messages.flatMap((m) => m.asks ?? []).filter((a: Ask) => a.state === "done" && a.args.transaction_id !== undefined && a.args.transaction_id === at.design!.draft && a.args.finalize !== "keep_open")
  const changed = messages.flatMap((m) => m.asks ?? []).filter((a: Ask) => a.state === "done" && a.args.transaction_id !== undefined && a.args.transaction_id === at.design!.draft).length
  return { id: at.design!.id, draft: ended.length ? undefined : at.design!.draft, key: `${at.id} ${changed}`, what: at.detail, doing }
}

/** What an app wants to do, for the person to read. Ending a Canva draft says so in words, in place of the draft's number. */
export function asked({ tool, args }: Pick<Ask, "tool" | "args">): { name: string; args: Record<string, unknown> } {
  const name = args.transaction_id !== undefined && { commit: "Save the changes", discard: "Drop the changes" }[String(args.finalize)]
  if (!name) return { name: tool, args }
  const { transaction_id: _t, finalize: _f, page_index: _p, operations, ...rest } = args
  return { name, args: { ...rest, ...(Array.isArray(operations) && operations.length && { operations }) } }
}

export function useDesign(messages: ChatMessage[], open: boolean) {
  const now = designOf(messages)
  const [versions, setVersions] = useState<Version[]>([])
  const [at, setAt] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const got = useRef("")
  const turn = useRef(0)
  const { id, draft, key, what } = now ?? {}

  const load = useCallback(async (page = 1) => {
    if (!id || !key) return
    const mine = ++turn.current
    setLoading(true)
    setError(undefined)
    try {
      const { image, title, pages = 1 } = await store.designNow(id, draft, page)
      if (mine !== turn.current) return
      const v: Version = { key, id, image, title, pages, page, draft: Boolean(draft), what }
      setVersions((all) => {
        const last = all.at(-1)
        // another page, or no difference to see: the same version
        const same = last && last.id === id && (last.key === key || (last.page === page && last.image === image))
        const next = same ? [...all.slice(0, -1), v] : [...all, v].slice(-30)
        setAt(next.length - 1)
        return next
      })
    } catch (e) {
      if (mine === turn.current) setError(e instanceof Error ? e.message : "The design didn't load.")
    } finally {
      if (mine === turn.current) setLoading(false)
    }
  }, [id, draft, key, what])

  useEffect(() => {
    if (!open || !key || got.current === key) return
    got.current = key
    load()
  }, [open, key, load])

  return { now, version: versions[at] as Version | undefined, count: versions.length, loading, error, load, back: at > 0 ? () => setAt(at - 1) : undefined, forward: at < versions.length - 1 ? () => setAt(at + 1) : undefined }
}
export type DesignNow = ReturnType<typeof useDesign>

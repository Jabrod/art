"use client"

/**
 * Lists the studio has already loaded, kept while the page is open: coming back to a screen shows
 * them at once and refreshes them behind. Nothing is written to disk.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import type { MediaKind } from "@/lib/board"
import { store, type ChatMessage, type LibraryAsset } from "@/lib/store"

const memory = new Map<string, unknown>()
export const kept = <T,>(key: string) => memory.get(key) as T | undefined
export const keep = <T,>(key: string, value: T) => {
  memory.set(key, value)
  return value
}
export const drop = (key: string) => memory.delete(key)

/** Changes every kept list whose name starts so. */
export const revise = <T,>(prefix: string, change: (value: T) => T) => {
  for (const [key, value] of memory) if (key.startsWith(prefix)) memory.set(key, change(value as T))
}

type Change<T> = T | null | ((cur: T | null) => T | null)

/** A list by name: what's kept, then what the server says. `null` until there is something to show. */
export function useKept<T>(key: string, load: () => Promise<T>, onError?: (e: unknown) => void, first?: () => T | undefined) {
  const [state, setState] = useState<{ key: string; value: T | null }>(() => ({ key, value: kept<T>(key) ?? first?.() ?? null }))
  const value = state.key === key ? state.value : (kept<T>(key) ?? first?.() ?? null)
  const fns = useRef({ load, onError })
  fns.current = { load, onError }
  const now = useRef({ key, value })
  now.current = { key, value }

  const set = useCallback((change: Change<T>) => {
    const { key, value } = now.current
    const next = typeof change === "function" ? (change as (cur: T | null) => T | null)(value) : change
    now.current = { key, value: next }
    if (next !== null) keep(key, next)
    setState({ key, value: next })
  }, [])

  const refresh = useCallback(async () => {
    const asked = now.current.key
    try {
      const next = await fns.current.load()
      keep(asked, next)
      if (now.current.key === asked) set(next)
    } catch (e) {
      if (now.current.key === asked) fns.current.onError?.(e)
    }
  }, [set])

  useEffect(() => {
    refresh()
  }, [key, refresh])

  return [value, set, refresh] as const
}

/** The Library's newest files of a kind, taken from the whole list while that kind's own loads. */
export const assetsKey = (kind?: MediaKind) => `assets:${kind ?? "all"}`
export const firstAssets = (kind?: MediaKind) => () => {
  const list = kept<LibraryAsset[]>(assetsKey())
  const some = kind && list ? list.filter((a) => a.kind === kind) : list
  return some?.length ? some : undefined
}

export interface OpenChat {
  model: string
  messages: ChatMessage[]
}
const chatKey = (id: string) => `chat:${id}`
export const keptChat = (id: string) => kept<OpenChat>(chatKey(id))
export const keepChat = (id: string, chat: OpenChat) => keep(chatKey(id), chat)
export const dropChat = (id: string) => drop(chatKey(id))

const loading = new Map<string, Promise<OpenChat>>()
/** Loads a chat once, however many ask (pointing at one in the sidebar starts it). */
export function loadChat(id: string) {
  let p = loading.get(id)
  if (!p) {
    p = store.getChat(id).then(({ chat, messages }) => keepChat(id, { model: chat.model, messages }))
    loading.set(id, p)
    p.finally(() => loading.delete(id)).catch(() => undefined)
  }
  return p
}

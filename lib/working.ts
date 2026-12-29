"use client"

/** Images, edits and voiceovers being made. It runs here, not in a page, so leaving one doesn't lose it. */
import { create } from "zustand"
import type { AssetRef, MediaKind } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { asLibrary, tell } from "@/lib/library"
import { ArtError, store, type Credits, type LibraryAsset } from "@/lib/store"

export interface Work {
  id: string
  kind: MediaKind
  prompt: string
  /** width over height */
  ratio: number
  count: number
  /** the image being edited */
  from?: string
  error?: string
  run: () => Promise<{ assets: (AssetRef & Partial<LibraryAsset>)[]; credits?: Credits }>
}

export const useWorking = create<{ list: Work[] }>(() => ({ list: [] }))
const patch = (change: (list: Work[]) => Work[]) => useWorking.setState((s) => ({ list: change(s.list) }))
export const dismissWork = (id: string) => patch((l) => l.filter((w) => w.id !== id))

/** Shows an error, and the plans when it was about credits. */
export function complain(e: unknown) {
  const message = e instanceof Error ? e.message : "That didn't work. Try again."
  useApp.getState().toast(message, "error")
  if (e instanceof ArtError && ["insufficient_credits", "limit_reached", "pro_required"].includes(e.code)) {
    useApp.getState().loadMe()
    useApp.getState().openPlans(message)
  }
  return message
}

async function run(w: Work): Promise<LibraryAsset[] | null> {
  try {
    const { assets, credits } = await w.run()
    const made = assets.map((a) => asLibrary({ source: "generated", prompt: w.prompt, from: w.from, ...a, createdAt: new Date().toISOString() }))
    tell({ added: made })
    dismissWork(w.id)
    if (credits) useApp.getState().setCredits(credits)
    return made
  } catch (e) {
    const error = complain(e)
    // an edit is asked for again where it was asked for; the rest stays on its page
    if (w.from) dismissWork(w.id)
    else patch((l) => l.map((x) => (x.id === w.id ? { ...x, error } : x)))
    return null
  }
}

/** Starts it, and resolves with what was made, or null. */
export function work(w: Omit<Work, "id">) {
  const it = { ...w, id: crypto.randomUUID() }
  patch((l) => [it, ...l])
  return run(it)
}

export function again(w: Work) {
  patch((l) => l.map((x) => (x.id === w.id ? { ...x, error: undefined } : x)))
  return run(w)
}

"use client"

/** How the studio looks and behaves for this person, on this browser. Set in Settings. */
import { create } from "zustand"

export interface Settings {
  /** snow in the winter weeks */
  snow: boolean
  /** pages, panels and pictures change without moving */
  still: boolean
}
const KEY = "jabrod-art:settings"
const DEFAULTS: Settings = { snow: true, still: false }
const saved = (): Partial<Settings> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}")
  } catch {
    return {}
  }
}
const mark = (s: Settings) => {
  if (typeof document !== "undefined") document.documentElement.toggleAttribute("data-still", s.still)
}

export const useSettings = create<Settings & { set(change: Partial<Settings>): void }>((set, get) => ({
  ...DEFAULTS,
  set: (change) => {
    set(change)
    const { snow, still } = get()
    mark({ snow, still })
    try {
      localStorage.setItem(KEY, JSON.stringify({ snow, still }))
    } catch {}
  },
}))

/** Read after the first render, which is the same for everyone. */
export function loadSettings() {
  const s = { ...DEFAULTS, ...saved() }
  useSettings.setState(s)
  mark(s)
}

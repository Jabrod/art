"use client"

/** The apps a person connected, which of them chats may use, and which may change things without asking. They are kept by jabrod.com; the choices are this browser's. */
import { create } from "zustand"
import { store, type AppOffer, type ConnectedApp } from "@/lib/store"

const OFF = "jabrod-art:apps-off"
const GO = "jabrod-art:apps-go"
const read = (key: string): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
const write = (key: string, list: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {}
}

interface AppsState {
  apps: ConnectedApp[] | null
  offers: AppOffer[]
  off: string[]
  /** these change things without asking; deleting still asks */
  go: string[]
  load(): Promise<void>
  toggle(id: string): void
  setGo(ids: string[], go: boolean): void
}
export const useApps = create<AppsState>((set, get) => ({
  apps: null,
  offers: [],
  off: [],
  go: [],
  load: async () => set({ ...(await store.listApps()), off: read(OFF), go: read(GO) }),
  toggle: (id) => {
    const off = get().off.includes(id) ? get().off.filter((x) => x !== id) : [...get().off, id]
    set({ off })
    write(OFF, off)
  },
  setGo: (ids, on) => {
    const go = [...get().go.filter((x) => !ids.includes(x)), ...(on ? ids : [])]
    set({ go })
    write(GO, go)
  },
}))

const LOGOS = { "canva.com": "canva", "notion.com": "notion", "miro.com": "miro", "airtable.com": "airtable", "granola.ai": "granola", "clickup.com": "clickup", "linear.app": "linear" }
/** An app's own logo, by where it is. */
export function logoOf(url: string): string | undefined {
  if (!URL.canParse(url)) return
  const { hostname } = new URL(url)
  const of = Object.entries(LOGOS).find(([site]) => hostname === site || hostname.endsWith(`.${site}`))?.[1]
  return of && `/apps/${of}.webp`
}

/** The ones the next message may use. */
export const appsOn = ({ apps, off }: Pick<AppsState, "apps" | "off">) => (apps ?? []).filter((a) => !a.signIn && !off.includes(a.id))
/** What a message says about them: which it may use, and which of those needn't ask. */
export function appsFor(list: { id: string }[]): { apps?: string[]; goAhead?: string[] } {
  const apps = list.map((a) => a.id)
  const goAhead = useApps.getState().go.filter((id) => apps.includes(id))
  return { ...(apps.length && { apps }), ...(goAhead.length && { goAhead }) }
}

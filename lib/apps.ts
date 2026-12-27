"use client"

/** The apps a person connected, and which of them chats may use. They are kept by jabrod.com; the switches are this browser's. */
import { create } from "zustand"
import { store, type AppOffer, type ConnectedApp } from "@/lib/store"

const OFF = "jabrod-art:apps-off"
const readOff = (): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(OFF) ?? "[]")
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

interface AppsState {
  apps: ConnectedApp[] | null
  offers: AppOffer[]
  off: string[]
  load(): Promise<void>
  toggle(id: string): void
}
export const useApps = create<AppsState>((set, get) => ({
  apps: null,
  offers: [],
  off: [],
  load: async () => set({ ...(await store.listApps()), off: readOff() }),
  toggle: (id) => {
    const off = get().off.includes(id) ? get().off.filter((x) => x !== id) : [...get().off, id]
    set({ off })
    try {
      localStorage.setItem(OFF, JSON.stringify(off))
    } catch {}
  },
}))

/** The ones the next message may use. */
export const appsOn = ({ apps, off }: Pick<AppsState, "apps" | "off">) => (apps ?? []).filter((a) => !a.signIn && !off.includes(a.id))

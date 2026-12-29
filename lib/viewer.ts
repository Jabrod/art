"use client"

/** The file that is open over the page, the ones beside it, and the versions made from it. */
import { create } from "zustand"
import { asLibrary } from "@/lib/library"
import type { AssetRef } from "@/lib/board"
import type { LibraryAsset } from "@/lib/store"

type Any = AssetRef & Partial<LibraryAsset>
interface ViewerState {
  asset: LibraryAsset | null
  list: LibraryAsset[]
  /** versions of the same picture, oldest first */
  trail: LibraryAsset[]
  open(asset: Any, list?: Any[]): void
  show(asset: LibraryAsset): void
  /** a new version, shown if the one it came from still is */
  grew(from: string, made: LibraryAsset): boolean
  close(): void
}

/** What a picture came from and what came from it, oldest first. */
export function family(asset: LibraryAsset, list: LibraryAsset[]): LibraryAsset[] {
  const all = new Map([...list, asset].map((a) => [a.id, a]))
  const out = [asset]
  for (let up = asset.from && all.get(asset.from); up && !out.includes(up); up = up.from ? all.get(up.from) : undefined) out.unshift(up)
  for (let i = 0; i < out.length; i++) for (const a of all.values()) if (a.from === out[i].id && !out.includes(a)) out.push(a)
  const root = out[0]
  return [root, ...out.slice(1).sort((a, b) => a.createdAt.localeCompare(b.createdAt))]
}

export const useViewer = create<ViewerState>((set, get) => ({
  asset: null,
  list: [],
  trail: [],
  open: (a, l = []) => {
    const asset = asLibrary(a)
    const list = l.map(asLibrary)
    set({ asset, list, trail: family(asset, list) })
  },
  show: (asset) => {
    const { trail, list } = get()
    set({ asset, trail: trail.some((a) => a.id === asset.id) ? trail : family(asset, list) })
  },
  grew: (from, made) => {
    const { asset, trail, list } = get()
    if (!trail.some((a) => a.id === from)) return false
    set({ trail: [...trail, made], list: [made, ...list], ...(asset?.id === from && { asset: made }) })
    return asset?.id === from
  },
  close: () => set({ asset: null }),
}))

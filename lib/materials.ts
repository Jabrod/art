"use client"

/** The images the next one is made from: references for an image, the first and last frame of a clip. */
import { create } from "zustand"
import { useApp } from "@/lib/app-state"
import { uploadAll } from "@/lib/library"
import { modelFor, SAME, useMaker, videoModelChange } from "@/lib/maker"
import type { LibraryAsset } from "@/lib/store"

export type Slot = "refs" | "start" | "end"
export interface Part {
  id: string
  preview: string
  name?: string
  /** missing while it uploads */
  asset?: LibraryAsset
}
const ROOM: Record<Slot, number> = { refs: 6, start: 1, end: 1 }

interface Materials {
  refs: Part[]
  start: Part[]
  end: Part[]
}
export const useMaterials = create<Materials>(() => ({ refs: [], start: [], end: [] }))
const { getState: now, setState: set } = useMaterials

/** Moves to a model that can use what was added. */
function fit(slot: Slot) {
  const { models, me } = useApp.getState()
  const { s, set: tune } = useMaker.getState()
  if (slot === "refs") {
    const imageModel = modelFor(models?.image, s.imageModel, (m) => (m.refs ?? 0) >= now().refs.length)
    tune({ imageModel, ...(now().refs.length === 1 && { imageAspect: SAME }) })
  } else {
    const least = slot === "end" ? 2 : 1
    const cheap = [...(models?.video ?? [])].sort((a, b) => Math.min(...Object.values(a.creditsPerSecond)) - Math.min(...Object.values(b.creditsPerSecond)))
    const id = modelFor(cheap, s.videoModel, (m) => (m.frames ?? 0) >= least)
    if (id !== s.videoModel) tune(videoModelChange(models, s, id, me?.credits?.left))
  }
}

export function addAssets(slot: Slot, assets: LibraryAsset[]) {
  const pictures = assets.filter((a) => a.kind === "image").map((asset): Part => ({ id: asset.id, preview: asset.thumb ?? asset.url, name: asset.name, asset }))
  if (!pictures.length) return
  const kept = ROOM[slot] === 1 ? [] : now()[slot].filter((p) => !pictures.some((x) => x.id === p.id))
  set({ [slot]: [...kept, ...pictures].slice(0, ROOM[slot]) })
  fit(slot)
}

export async function addFiles(slot: Slot, files: File[]) {
  const pictures = files.filter((f) => f.type.startsWith("image/"))
  if (!pictures.length) return useApp.getState().toast("Add an image: PNG, JPEG, WebP, GIF or AVIF.", "error")
  const room = ROOM[slot] === 1 ? 1 : ROOM[slot] - now()[slot].length
  if (pictures.length > room) useApp.getState().toast(`Up to ${ROOM[slot]} images.`, "info")
  await Promise.all(
    pictures.slice(0, room).map(async (file) => {
      const part: Part = { id: crypto.randomUUID(), preview: URL.createObjectURL(file), name: file.name }
      set({ [slot]: ROOM[slot] === 1 ? [part] : [...now()[slot], part] })
      fit(slot)
      const [asset] = await uploadAll([file])
      set({ [slot]: now()[slot].flatMap((p) => (p.id !== part.id ? [p] : asset ? [{ ...p, asset }] : [])) })
    }),
  )
}

export const removePart = (slot: Slot, id: string) => set({ [slot]: now()[slot].filter((p) => p.id !== id) })

/** Ids to send, or null while something is still uploading. */
export const idsOf = (parts: Part[]) => (parts.every((p) => p.asset) ? parts.map((p) => p.asset!.id) : null)

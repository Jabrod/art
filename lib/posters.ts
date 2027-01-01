"use client"

/** A clip's first frame, kept with it, so the next time it is a small picture that loads and not the clip. */
import { store, type LibraryAsset } from "./store"

const SIDE = 720
const done = new Set<string>()

export function keepPoster(asset: LibraryAsset, clip: HTMLVideoElement) {
  if (asset.thumb || asset.url.startsWith("idb:") || done.has(asset.id) || !clip.videoWidth) return
  done.add(asset.id)
  const by = Math.min(1, SIDE / Math.max(clip.videoWidth, clip.videoHeight))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(clip.videoWidth * by)
  canvas.height = Math.round(clip.videoHeight * by)
  try {
    canvas.getContext("2d")!.drawImage(clip, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((picture) => void (picture && store.keepPoster(asset.id, picture).catch(() => undefined)), "image/jpeg", 0.85)
  } catch {
    // one that can't be read goes on showing itself
  }
}

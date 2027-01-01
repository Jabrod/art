import type { AssetRef } from "./board"

export interface Copies {
  /** a small copy, for walls of them */
  thumb?: string
  /** one for a whole screen, when the picture itself is heavy */
  view?: string
  /** its colours, in a few hundred letters */
  blur?: string
}

/** The sides the server makes the copies at (jbd_home lib/platform/image-tools.ts). */
const THUMB = 720
const VIEW = 1920

/**
 * The copies of a picture a browser can choose from, for a frame `sizes` wide: it takes the smallest one that is still
 * sharp there. Without a known size, or copies, it is the picture itself.
 */
export function sources(a: AssetRef & Copies, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  const { width: w, height: h } = a
  if (!w || !h || (!a.thumb && !a.view)) return { src: a.url }
  const wide = (side: number) => Math.round(w * Math.min(1, side / Math.max(w, h)))
  const at = new Map<number, string>()
  if (a.thumb) at.set(wide(THUMB), a.thumb)
  if (a.view) at.set(wide(VIEW), a.view)
  // a copy as large as the picture gives way to the picture, unless the picture is heavy
  if (!a.view || wide(VIEW) < w) at.set(w, a.url)
  return { src: a.view ?? a.url, srcSet: [...at].map(([width, url]) => `${url} ${width}w`).join(", "), sizes }
}

/** What shows in a frame until its picture has loaded. */
export const soft = (a: Copies, sharp = false) => {
  const url = (sharp && a.thumb) || a.blur
  return url ? { backgroundImage: `url("${url}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined
}

/**
 * The artwork behind the home and sign-in screens: images the Studio's own models made, each with
 * the prompt that made it (Jabrod's showcase, also on art.jabrod.com). Only add real output here,
 * with its real prompt and model.
 */
export interface Artwork {
  /** under /studio (public/) */
  src: string
  prompt: string
  model: string
}

export const ARTWORK: Artwork[] = [
  { src: "/art/monsoon.webp", prompt: "Monsoon clouds over a quiet terraced city at blue hour", model: "FLUX.3" },
  { src: "/art/cyclist.webp", prompt: "A lone cyclist on a misty street at dawn, film still", model: "FLUX.3" },
  { src: "/art/studio-desk.webp", prompt: "An artist's desk at night with paint jars and a warm lamp", model: "FLUX.3" },
  { src: "/art/teacup.webp", prompt: "A cream ceramic tea cup with rising steam, coral rim light", model: "FLUX.3" },
]

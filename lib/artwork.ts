/**
 * What moves behind the home, studio and sign-in screens. The pictures are what the Studio's own
 * models made, each with the prompt that made it (Jabrod's showcase, also on art.jabrod.com). The
 * film is a clip from the Videos page's cards (lib/designs.ts, "drone"), cut wide. The wave is the loudness of a voiceover a Studio voice
 * spoke, with its words. Only add real output here, with its real prompt and model.
 */
import type { StudioKind } from "@/lib/kinds"

export interface Scene {
  /** under /studio (public/); a film's first frame when there is one */
  src: string
  film?: string
  /** loudness through the clip, 0 to 100 */
  wave?: number[]
  prompt: string
  model: string
  /** opens this screen in place of using the prompt */
  href?: string
}

export const ARTWORK: Scene[] = [
  { src: "/art/monsoon.webp", prompt: "Monsoon clouds over a quiet terraced city at blue hour", model: "FLUX.3" },
  { src: "/art/cyclist.webp", prompt: "A lone cyclist on a misty street at dawn, film still", model: "FLUX.3" },
  { src: "/art/studio-desk.webp", prompt: "An artist's desk at night with paint jars and a warm lamp", model: "FLUX.3" },
  { src: "/art/teacup.webp", prompt: "A cream ceramic tea cup with rising steam, coral rim light", model: "FLUX.3" },
]
const [monsoon, cyclist, desk, teacup] = ARTWORK

const WELCOME = [
  1, 95, 67, 99, 100, 95, 70, 72, 31, 21, 74, 74, 55, 63, 25, 15, 87, 60, 24, 23, 66, 54, 15, 6, 29, 97, 90, 92, 76, 86, 73, 40, 2, 1, 0, 70, 78, 79, 70, 41, 7, 1, 4, 4, 6,
  25, 70, 46, 38, 60, 45, 43, 35, 25, 20, 8, 4,
]

/** Each kind of work has its own scenes; no two kinds share one. */
export const SCENES: Record<StudioKind, Scene[]> = {
  chat: [monsoon],
  image: [cyclist, teacup],
  video: [{ src: "/art/drone.webp", film: "/art/drone.mp4", prompt: "A winding mountain road after snowfall at sunrise", model: "Google Veo" }],
  audio: [{ src: desk.src, wave: WELCOME, prompt: "Welcome to Jabrod Art Studio.", model: "Gemini 3.8 Flash TTS" }],
}

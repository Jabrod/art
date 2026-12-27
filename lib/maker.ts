"use client"

/**
 * What the composer will make with: the person's last model and options for each kind, kept in this
 * browser. The pick functions turn them into settings the chosen model really has, from the model
 * list the API returned; nothing here names a model.
 */
import { create } from "zustand"
import type { ChatModel, ChatOptions, Credits, Models } from "@/lib/store"
import type { StudioKind } from "@/lib/kinds"

export interface MakerSettings {
  imageModel: string
  imageAspect: string
  count: number
  videoModel: string
  videoAspect: string
  seconds: number
  resolution: string
  sound: boolean
  voiceModel: string
  voice: string
  /** effort and thinking, by chat model */
  chat: Record<string, ChatOptions>
}

export const DEFAULTS: MakerSettings = {
  imageModel: "", imageAspect: "1:1", count: 1,
  videoModel: "", videoAspect: "16:9", seconds: 5, resolution: "720p", sound: false,
  voiceModel: "", voice: "",
  chat: {},
}

const choose = <T extends { id: string; default?: boolean }>(list: T[] | undefined, id: string) =>
  list?.find((m) => m.id === id) ?? list?.find((m) => m.default) ?? list?.[0]

const oneOf = <T,>(options: T[], ...wanted: T[]) => wanted.find((w) => options.includes(w)) ?? options[0]

export function pickImage(models: Models | null, s: MakerSettings) {
  const model = choose(models?.image, s.imageModel)
  return model && { model, aspect: oneOf(model.aspects, s.imageAspect), count: s.count }
}

export function pickVideo(models: Models | null, s: MakerSettings) {
  const model = choose(models?.video, s.videoModel)
  if (!model) return undefined
  const sound = s.sound && model.audio
  // some models make sound only at some resolutions
  const resolutions = sound ? model.resolutions.filter((r) => model.audioCreditsPerSecond[r] !== undefined) : model.resolutions
  return {
    model,
    aspect: oneOf(model.aspects, s.videoAspect),
    seconds: oneOf(model.durations, s.seconds, 5),
    resolutions: resolutions.length ? resolutions : model.resolutions,
    resolution: oneOf(resolutions.length ? resolutions : model.resolutions, s.resolution, "720p"),
    sound,
  }
}

export function pickVoice(models: Models | null, s: MakerSettings) {
  const model = choose(models?.voice, s.voiceModel)
  return model && { model, voice: oneOf(model.voices, s.voice) as string | undefined }
}

/** Effort and thinking for a chat model: only what the API says that model has. */
export function pickChat(model: ChatModel | undefined, s: MakerSettings): ChatOptions {
  if (!model) return {}
  const saved = s.chat[model.id] ?? {}
  const out: ChatOptions = {}
  if (model.efforts?.length) out.effort = oneOf(model.efforts, saved.effort ?? model.effort ?? "", model.effort ?? "medium")
  if (model.thinking) out.thinking = saved.thinking ?? false
  return out
}

/** Credits a generation would cost; undefined for chat, which is charged by its length. */
export function costOf(kind: StudioKind, models: Models | null, s: MakerSettings, prompt: string): number | undefined {
  if (kind === "image") {
    const p = pickImage(models, s)
    return p && p.model.credits * p.count
  }
  if (kind === "video") {
    const p = pickVideo(models, s)
    if (!p) return undefined
    const rate = (p.sound ? p.model.audioCreditsPerSecond : p.model.creditsPerSecond)[p.resolution] ?? p.model.creditsPerSecond[p.resolution] ?? 0
    return rate * p.seconds
  }
  if (kind === "audio") {
    const p = pickVoice(models, s)
    return p && Math.max(1, (p.model.creditsPer1k * [...prompt].length) / 1000)
  }
  return undefined
}

/** Video follows the server: locked only when /api/art/me says this account doesn't have it. */
export const videoLocked = (credits?: { video?: boolean }) => credits?.video === false

/**
 * Whether this is a paid plan. By name first: having AI video doesn't make an account paid, since
 * Free accounts can have it too.
 */
export const isPaid = (credits?: Partial<Credits> & { plan?: string; pro?: boolean }) =>
  credits?.plan ? credits.plan.toLowerCase() !== "free" : Boolean(credits?.pro)

const KEY = "jabrod-art:maker"
const saved = (): Partial<MakerSettings> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}")
  } catch {
    return {}
  }
}

export const useMaker = create<{ s: MakerSettings; set(change: Partial<MakerSettings>): void }>((set, get) => ({
  s: { ...DEFAULTS, ...saved() },
  set: (change) => {
    const s = { ...get().s, ...change }
    set({ s })
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {}
  },
}))

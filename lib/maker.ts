"use client"

/**
 * What the composer will make with: the person's last model and options for each kind, kept in this
 * browser. The pick functions turn them into settings the chosen model really has, from the model
 * list the API returned; nothing here names a model.
 */
import { create } from "zustand"
import type { ChatModel, ChatOptions, Credits, Models, VideoModel } from "@/lib/store"
import type { StudioKind } from "@/lib/kinds"
import { nearestShape, placeOf } from "@/lib/places"

export interface MakerSettings {
  imageModel: string
  imageAspect: string
  /** "" = the model's own */
  quality: string
  /** where it is going, a key of PLACES; sets the shape */
  place: string
  count: number
  videoModel: string
  videoAspect: string
  /** 0 = not chosen */
  seconds: number
  resolution: string
  sound: boolean
  voiceModel: string
  voice: string
  /** the assistant plans and makes images and clips, with everything it has */
  assistant: boolean
  /** effort and thinking, by chat model */
  chat: Record<string, ChatOptions>
}

export const DEFAULTS: MakerSettings = {
  imageModel: "", imageAspect: "1:1", quality: "", place: "", count: 1,
  videoModel: "", videoAspect: "16:9", seconds: 0, resolution: "720p", sound: false,
  voiceModel: "", voice: "",
  assistant: false,
  chat: {},
}

const choose = <T extends { id: string; default?: boolean }>(list: T[] | undefined, id: string) =>
  list?.find((m) => m.id === id) ?? list?.find((m) => m.default) ?? list?.[0]

const oneOf = <T,>(options: T[], ...wanted: T[]) => wanted.find((w) => options.includes(w)) ?? options[0]

/** The shape of the image it works from. */
export const SAME = "same"

/** `refs`: how many images were given to work from. The model takes as many as it can. */
export function pickImage(models: Models | null, s: MakerSettings, refs = 0) {
  const model = choose(models?.image, s.imageModel)
  if (!model) return undefined
  const from = Math.min(refs, model.refs ?? 0)
  const place = placeOf("image", s.place)
  const qualities = model.qualities ?? []
  const quality = qualities.length ? oneOf(qualities.map((q) => q.id), s.quality, model.quality ?? "") : undefined
  return {
    model,
    aspect: place ? nearestShape(model.aspects, place.shape) : from && s.imageAspect === SAME ? SAME : oneOf(model.aspects, s.imageAspect),
    count: s.count,
    quality,
    from,
    /** for each image made */
    credits: (qualities.find((q) => q.id === quality)?.credits ?? model.credits) + from * (model.refCredits ?? 0),
  }
}

/** The model to go on with once there are images to work from: the one picked if it takes them, else the usual one that does. */
export function modelFor<T extends { id: string; default?: boolean }>(list: T[] | undefined, id: string, takes: (m: T) => boolean): string {
  const now = choose(list, id)
  if (now && takes(now)) return id
  const able = list?.filter(takes) ?? []
  return (able.find((m) => m.default) ?? able[0])?.id ?? id
}

const rateOf = (m: VideoModel, resolution: string, sound: boolean) => (sound ? m.audioCreditsPerSecond : m.creditsPerSecond)[resolution] ?? m.creditsPerSecond[resolution] ?? 0

/**
 * How long a clip will be: the length chosen, or 5 s where the model has it. When that usual length
 * costs more than the credits left, the longest one that fits, or the shortest there is.
 */
export function videoSeconds(m: VideoModel, resolution: string, sound: boolean, chosen: number | undefined, left?: number) {
  if (chosen && m.durations.includes(chosen)) return chosen
  const rate = rateOf(m, resolution, sound)
  const usual = oneOf(m.durations, 5)
  if (left === undefined || rate * usual <= left) return usual
  const fits = m.durations.filter((d) => rate * d <= left)
  return fits.length ? Math.max(...fits) : Math.min(...m.durations)
}

/** `left`: the credits left, when known. */
export function pickVideo(models: Models | null, s: MakerSettings, left?: number) {
  const model = choose(models?.video, s.videoModel)
  if (!model) return undefined
  const sound = s.sound && model.audio
  const place = placeOf("video", s.place)
  // some models make sound only at some resolutions
  const resolutions = sound ? model.resolutions.filter((r) => model.audioCreditsPerSecond[r] !== undefined) : model.resolutions
  const offered = resolutions.length ? resolutions : model.resolutions
  const resolution = oneOf(offered, s.resolution, "720p")
  return {
    model,
    aspect: place ? nearestShape(model.aspects, place.shape) : oneOf(model.aspects, s.videoAspect),
    seconds: videoSeconds(model, resolution, sound, s.seconds, left),
    resolutions: offered,
    resolution,
    sound,
  }
}

/** The settings for another video model. A length chosen before is let go if it's too dear there. */
export function videoModelChange(models: Models | null, s: MakerSettings, videoModel: string, left?: number): Partial<MakerSettings> {
  const cost = costOf("video", models, { ...s, videoModel }, "", left) ?? 0
  return left !== undefined && cost > left ? { videoModel, seconds: 0 } : { videoModel }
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
  if (model.thinking === "on" || model.thinking === "off") out.thinking = saved.thinking ?? model.thinking === "on"
  // with thinking off there is nothing for effort to set
  if (model.efforts?.length && out.thinking !== false) out.effort = [saved.effort, model.effort].find((e) => e && model.efforts!.includes(e))
  return out
}

/** Credits a generation would cost; undefined for chat, which is charged by its length. */
export function costOf(kind: StudioKind, models: Models | null, s: MakerSettings, prompt: string, left?: number, refs = 0): number | undefined {
  if (kind === "image") {
    const p = pickImage(models, s, refs)
    return p && p.credits * p.count
  }
  if (kind === "video") {
    const p = pickVideo(models, s, left)
    return p && rateOf(p.model, p.resolution, p.sound) * p.seconds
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

/** The chat model picked last, which new chats start with. */
export const CHAT_MODEL_KEY = "jabrod-art:chat-model"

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

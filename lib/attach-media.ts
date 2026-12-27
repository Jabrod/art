"use client"

/**
 * Recordings and clips for a chat. The sound is decoded here, whatever its format, and jabrod.com writes down what is said,
 * piece by piece (POST /api/art/transcribe). A clip also gives a few moments as pictures. Nothing is sent as audio or video.
 */
import { useApp } from "@/lib/app-state"
import { cantRead, picture, textFile } from "@/lib/attach"
import { ArtError, store, type ChatFile } from "@/lib/store"

export const MEDIA_LIMITS = { minutes: 60, bytes: 300 * 1024 * 1024, frames: 6 } as const
const RATE = 16_000
/** Two minutes of this sound is 3.8 MB; a request holds a little over 4. */
const PIECE = 120 * RATE

export const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  const two = (n: number) => String(n).padStart(2, "0")
  return t >= 3600 ? `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}` : `${Math.floor(t / 60)}:${two(t % 60)}`
}

/** Where to cut: near each two minutes, in the quietest tenth of a second, so words stay whole. */
export function cuts(sound: Float32Array, piece = PIECE) {
  const step = RATE / 10
  const out: [number, number][] = []
  for (let from = 0; from < sound.length; ) {
    let to = Math.min(sound.length, from + piece)
    if (to < sound.length) {
      let least = Infinity
      for (let at = to - step; at > to - Math.min(8 * RATE, piece / 2); at -= step) {
        let sum = 0
        for (let i = at; i < at + step; i += 4) sum += Math.abs(sound[i])
        if (sum < least) {
          least = sum
          to = at + step / 2
        }
      }
    }
    out.push([from, to])
    from = to
  }
  return out
}

/** One channel, 16,000 samples a second, 16 bits: what the server takes. */
export function wavOf(sound: Float32Array) {
  const b = new DataView(new ArrayBuffer(44 + sound.length * 2))
  const word = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)))
  word(0, "RIFF")
  b.setUint32(4, 36 + sound.length * 2, true)
  word(8, "WAVEfmt ")
  b.setUint32(16, 16, true)
  b.setUint16(20, 1, true)
  b.setUint16(22, 1, true)
  b.setUint32(24, RATE, true)
  b.setUint32(28, RATE * 2, true)
  b.setUint16(32, 2, true)
  b.setUint16(34, 16, true)
  word(36, "data")
  b.setUint32(40, sound.length * 2, true)
  sound.forEach((x, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true))
  return new Blob([b.buffer as ArrayBuffer], { type: "audio/wav" })
}

type Said = { text: string; start: number; end: number }
/** What was said as lines of up to half a minute, each with its time. */
export function lines(all: Said[]) {
  const out: { at: number; text: string }[] = []
  for (const s of all) {
    const last = out.at(-1)
    if (last && s.start - last.at < 30) last.text += ` ${s.text}`
    else out.push({ at: s.start, text: s.text })
  }
  return out.map((l) => `[${clock(l.at)}] ${l.text}`).join("\n")
}

async function decode(file: File) {
  // decoded straight to the rate that is needed, which keeps an hour of sound small enough
  const context = new OfflineAudioContext(1, 1, RATE)
  const sound = await context.decodeAudioData(await file.arrayBuffer())
  const one = sound.getChannelData(0)
  if (sound.numberOfChannels > 1) {
    const other = sound.getChannelData(1)
    for (let i = 0; i < one.length; i++) one[i] = (one[i] + other[i]) / 2
  }
  return one
}

async function heard(sound: Float32Array): Promise<string> {
  const pieces = cuts(sound)
  const said: Said[][] = pieces.map(() => [])
  let next = 0
  let failed: unknown
  let stop = false
  const work = async () => {
    while (next < pieces.length && !stop) {
      const i = next++
      const [from, to] = pieces[i]
      const part = sound.subarray(from, to)
      // nothing but silence isn't worth asking about
      if (!part.some((x) => Math.abs(x) > 0.004)) continue
      const wav = wavOf(part)
      for (let tries = 0; ; tries++) {
        try {
          const r = await store.transcribe(wav)
          const start = from / RATE
          said[i] = r.segments?.length ? r.segments.map((s) => ({ text: s.text, start: start + s.start, end: start + s.end })) : r.text ? [{ text: r.text, start, end: to / RATE }] : []
          break
        } catch (e) {
          // too many in a minute: wait for the next one
          if (e instanceof ArtError && e.status === 429 && tries < 4) {
            await new Promise((ok) => setTimeout(ok, 15_000))
            continue
          }
          if (!(e instanceof ArtError && (e.status === 402 || e.status === 401)) && tries < 1) continue
          failed ??= e
          stop = e instanceof ArtError && (e.status === 402 || e.status === 401)
          said[i] = [{ text: `(${clock(from / RATE)} to ${clock(to / RATE)} couldn't be written down.)`, start: from / RATE, end: to / RATE }]
          break
        }
      }
    }
  }
  await Promise.all([work(), work(), work()])
  // a recording with a hole in it is worth keeping; one with nothing but holes isn't
  if (failed && (stop || said.flat().every((s) => s.text.startsWith("(")))) throw failed
  return lines(said.flat())
}

const until = (el: HTMLMediaElement, event: string, ms: number) =>
  new Promise<boolean>((ok) => {
    const done = (yes: boolean) => () => {
      clearTimeout(t)
      el.removeEventListener(event, right)
      el.removeEventListener("error", wrong)
      ok(yes)
    }
    const right = done(true)
    const wrong = done(false)
    const t = setTimeout(wrong, ms)
    el.addEventListener(event, right)
    el.addEventListener("error", wrong)
  })

export async function readMedia(file: File): Promise<ChatFile[]> {
  const { name } = file
  const url = URL.createObjectURL(file)
  // a video element plays sound too, and says whether there is a picture
  const el = document.createElement("video")
  el.muted = true
  el.preload = "auto"
  el.playsInline = true
  try {
    el.src = url
    const opened = await until(el, "loadedmetadata", 20_000)
    if (opened && !Number.isFinite(el.duration)) {
      // recorded in a browser: its length is known only at its end
      const known = until(el, "durationchange", 10_000)
      el.currentTime = 1e7
      await known
      if (!Number.isFinite(el.duration)) await until(el, "seeked", 5000)
    }
    const seconds = opened && Number.isFinite(el.duration) ? el.duration : 0
    const clip = opened && el.videoWidth > 0
    const canHear = Boolean(useApp.getState().models?.features?.includes("transcribe"))
    const long = seconds > MEDIA_LIMITS.minutes * 60 + 1
    const big = file.size > MEDIA_LIMITS.bytes
    if (!clip) {
      if (!canHear) throw cantRead(name, opened ? "is a recording, and chats can't listen to recordings yet" : "can't be opened by this browser. Save it as MP4 or MP3")
      if (long) throw cantRead(name, `is longer than ${MEDIA_LIMITS.minutes} minutes. Cut it into shorter parts`)
      if (big) throw cantRead(name, "is bigger than 300 MB. Save it as MP3")
    }

    let words = ""
    let quiet = ""
    if (!canHear) quiet = "Its sound wasn't listened to."
    else if (long) quiet = `Its sound wasn't listened to, because it is longer than ${MEDIA_LIMITS.minutes} minutes.`
    else if (big) quiet = "Its sound wasn't listened to, because the file is bigger than 300 MB."
    else {
      const sound = await decode(file).catch(() => null)
      if (!sound && !clip) throw cantRead(name, "can't be opened by this browser. Save it as MP4 or MP3")
      // some files say how long they are only once decoded
      if (sound && sound.length > (MEDIA_LIMITS.minutes * 60 + 60) * RATE) throw cantRead(name, `is longer than ${MEDIA_LIMITS.minutes} minutes. Cut it into shorter parts`)
      try {
        words = sound ? await heard(sound) : ""
        if (!words) quiet = sound ? "Nobody speaks in it." : "No sound was found in it."
      } catch (e) {
        if (!clip) throw e
        useApp.getState().toast(e instanceof Error ? e.message : `The sound of ${name} couldn't be written down.`, "error")
        quiet = "Its sound couldn't be written down."
      }
    }

    const pictures: ChatFile[] = []
    if (clip) {
      const count = seconds ? Math.min(MEDIA_LIMITS.frames, Math.max(1, Math.ceil(seconds / 2))) : 1
      for (let i = 0; i < count; i++) {
        const at = ((i + 0.5) / count) * seconds
        const there = until(el, "seeked", 10_000)
        el.currentTime = at
        if ((await there) && el.readyState >= 2) pictures.push(await picture(el, el.videoWidth, el.videoHeight, `${name}, at ${clock(at)}`))
      }
      if (!pictures.length && !words) throw cantRead(name, "can't be opened by this browser. Save it as MP4")
    }
    const about = `[${clip ? "Video" : "Recording"}${seconds ? `, ${clock(seconds)} long` : ""}.${pictures.length ? ` ${pictures.length === 1 ? "A picture from it comes" : `${pictures.length} pictures from it come`} with it.` : ""}${quiet ? ` ${quiet}` : " What is said in it, with times:"}]`
    return [textFile(name, words ? `${about}\n${words}` : about), ...pictures]
  } finally {
    el.removeAttribute("src")
    el.load()
    URL.revokeObjectURL(url)
  }
}

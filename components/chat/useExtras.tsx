"use client"

/** The files, skills, search and apps of the message being written. */
import { useCallback, useEffect, useRef, useState } from "react"
import { useApp } from "@/lib/app-state"
import { appsOn, useApps } from "@/lib/apps"
import { FILE_LIMITS, readFile } from "@/lib/attach"
import { ready, SKILL_LIMITS, type Skill } from "@/lib/skills"
import { partText, type Part } from "@/lib/pick"
import type { ChatFeature, ChatFile, MessageExtras } from "@/lib/store"
import type { Attachment, Extras } from "./Attach"

const NONE: ChatFeature[] = []

export function useExtras(vision: boolean | undefined, model: string | undefined) {
  const features = useApp((s) => s.models?.features) ?? NONE
  const toast = useApp((s) => s.toast)
  const [attached, setAttached] = useState<Attachment[]>([])
  const [skills, setSkills] = useState<Skill[]>([])
  const [search, onSearch] = useState(false)
  const [open, setOpen] = useState<"skills" | "apps" | null>(null)
  const { apps, off, load } = useApps()
  const now = useRef(attached)
  now.current = attached

  const canApps = features.includes("apps")
  /** the assistant works on the files themselves */
  const agent = features.includes("agent")
  useEffect(() => {
    if (canApps && !useApps.getState().apps) load().catch(() => undefined)
  }, [canApps, load])

  const change = useCallback((f: (cur: Attachment[]) => Attachment[]) => {
    now.current = f(now.current)
    setAttached(now.current)
  }, [])
  const onDetach = useCallback((id: string) => change((cur) => {
    const gone = cur.find((a) => a.id === id)
    if (gone?.preview) URL.revokeObjectURL(gone.preview)
    return cur.filter((a) => a.id !== id)
  }), [change])

  const onAttach = useCallback(
    async (files: File[]) => {
      const count = () => now.current.reduce((n, a) => n + (a.files?.length ?? 1), 0)
      const room = FILE_LIMITS.files - count()
      if (files.length > room) toast(`A message takes ${FILE_LIMITS.files} files.`, "error")
      const taken = files.slice(0, Math.max(0, room)).map((file) => ({ file, id: crypto.randomUUID() }))
      change((cur) => [...cur, ...taken.map(({ file, id }) => ({ id, name: file.name, preview: /^image\//.test(file.type) ? URL.createObjectURL(file) : undefined }))])
      await Promise.all(
        taken.map(async ({ file, id }) => {
          try {
            let read = await readFile(file, agent)
            if (!now.current.some((a) => a.id === id)) return
            // a scan's pages count as files, and everything together has one limit
            read = read.slice(0, FILE_LIMITS.files - (count() - 1))
            const used = now.current.flatMap((a) => a.files ?? []).reduce((n, f) => n + (f.kind === "text" ? (f.text?.length ?? 0) : 0), 0)
            const left = FILE_LIMITS.chars - used
            if (left < 500 && read.some((f) => f.kind === "text" && f.text!.length > left)) throw new Error(`There is no room left for ${file.name}. Send it in its own message.`)
            const files: ChatFile[] = read.map((f) => (f.kind === "text" && f.text!.length > left ? { ...f, text: f.text!.slice(0, left), cut: true } : f))
            change((cur) => cur.map((a) => (a.id === id ? { ...a, files } : a)))
          } catch (e) {
            onDetach(id)
            toast(e instanceof Error && !(e instanceof TypeError || e instanceof RangeError) ? e.message : `${file.name} couldn't be read.`, "error")
          }
        }),
      )
    },
    [change, onDetach, toast, agent],
  )

  /** A picture that is already in the Library goes with the message as it is. */
  const onPicture = useCallback(
    (a: { id: string; url: string; name?: string; thumb?: string }) => {
      if (now.current.some((x) => x.id === a.id)) return
      if (now.current.reduce((n, x) => n + (x.files?.length ?? 1), 0) >= FILE_LIMITS.files) return toast(`A message takes ${FILE_LIMITS.files} files.`, "error")
      const name = a.name || "Picture"
      change((cur) => [...cur, { id: a.id, name, preview: a.thumb ?? a.url, files: [{ kind: "image", name, assetId: a.id, url: a.url }] }])
    },
    [change, toast],
  )

  /** A part picked from a page goes with the message as a short text. */
  const onPart = useCallback(
    (p: Part, of: string) => {
      if (now.current.reduce((n, a) => n + (a.files?.length ?? 1), 0) >= FILE_LIMITS.files) return toast(`A message takes ${FILE_LIMITS.files} files.`, "error")
      change((cur) => [...cur, { id: crypto.randomUUID(), name: p.name, part: true, files: [{ kind: "text", name: p.name, text: partText(p, of) }] }])
    },
    [change, toast],
  )

  const onSkill = useCallback(
    async (s: Skill) => {
      if (skills.some((x) => x.id === s.id)) return setSkills((cur) => cur.filter((x) => x.id !== s.id))
      if (skills.length >= SKILL_LIMITS.on) return toast(`A chat uses ${SKILL_LIMITS.on} skills at a time.`, "error")
      setSkills((cur) => [...cur, s])
      if (s.text) return
      try {
        const whole = await ready(s)
        setSkills((cur) => cur.map((x) => (x.id === s.id ? whole : x)))
      } catch (e) {
        setSkills((cur) => cur.filter((x) => x.id !== s.id))
        toast(e instanceof Error ? e.message : "That skill couldn't be opened.", "error")
      }
    },
    [skills, toast],
  )

  const on = features.includes("apps") ? appsOn({ apps, off }) : []
  const extras: Extras = { features, attached, onAttach, onDetach, skills, onSkill, onSkills: () => setOpen("skills"), search, onSearch, apps: on, onApps: () => setOpen("apps") }

  /** What goes with a message now, or null when it can't go. Files stay with their message; skills and search stay on. */
  const take = (): (MessageExtras & { files?: ChatFile[] }) | null => {
    const files = attached.flatMap((a) => a.files ?? [])
    if (vision === false && !agent && files.some((f) => f.kind === "image")) {
      toast(`${model} can't look at pictures. Pick another model.`, "error")
      return null
    }
    return {
      ...(files.length && { files }),
      ...(skills.length && { skills: skills.map(({ name, text }) => ({ name, text: text! })) }),
      ...(search && { search }),
      ...(on.length && { apps: on.map((a) => a.id) }),
    }
  }
  const clear = () => {
    for (const a of attached) if (a.preview) URL.revokeObjectURL(a.preview)
    change(() => [])
  }
  return { extras, onPart, onPicture, take, clear, restore: (list: Attachment[]) => change((cur) => (cur.length ? cur : list.map((a) => ({ ...a, preview: undefined })))), open, setOpen }
}

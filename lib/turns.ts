/** The words of a reply with the work done between them, in the order they happened. */
import type { Step } from "@/lib/store"

export interface Piece<S> {
  /** what was written before the work */
  text: string
  steps: S[]
}

/** Steps know how much of the reply was written when they began. Text is never cut inside a code block. */
export function pieces<S extends Pick<Step, "at">>(content: string, steps: S[]): { pieces: Piece<S>[]; rest: string } {
  const out: Piece<S>[] = []
  let from = 0
  let at = -1
  for (const s of steps) {
    const next = Math.max(at, Math.min(s.at ?? 0, content.length))
    const text = content.slice(from, next)
    if (out.length && (next === at || !text.trim() || (content.slice(0, next).match(/^ {0,3}```/gm)?.length ?? 0) % 2)) {
      out.at(-1)!.steps.push(s)
      continue
    }
    out.push({ text, steps: [s] })
    from = at = next
  }
  return { pieces: out, rest: content.slice(from) }
}

const n = (count: number, one: string, many = `${one}s`) => (count === 1 ? `${/^[aeiou]/.test(one) ? "an" : "a"} ${one}` : `${count} ${many}`)
const SAID: Record<string, (steps: { text: string }[]) => string> = {
  file: (s) => `wrote ${n(new Set(s.map((x) => x.text)).size, "file")}`,
  run: (s) => `ran ${n(s.length, "command")}`,
  search: () => "searched the web",
  read: (s) => `read ${n(s.length, "page")}`,
  image: (s) => `made ${n(s.length, "picture")}`,
  get: (s) => `downloaded ${n(s.length, "file")}`,
  app: () => "used your apps",
  remember: (s) => `remembered ${n(s.length, "note")}`,
  forget: (s) => `forgot ${n(s.length, "note")}`,
  chats: () => "looked in your chats",
  change: (s) => `changed ${n(s.length, "picture")}`,
  clip: (s) => `made ${n(s.length, "clip")}`,
  voice: (s) => `recorded ${n(s.length, "voiceover")}`,
  find: () => "looked in your Library",
  session: (s) => `ran ${n(s.length, "session")}`,
}

/** "Wrote 3 files, ran a command", in the order it was first done. */
export function summary(steps: { tool: string; text: string }[]) {
  const said = [...new Set(steps.map((s) => s.tool))].flatMap((tool) => SAID[tool]?.(steps.filter((s) => s.tool === tool)) ?? []).join(", ")
  return said ? said[0].toUpperCase() + said.slice(1) : `${steps.length} ${steps.length === 1 ? "step" : "steps"}`
}

/** A reply that brings pictures or clips sometimes ends on their numbers in the chat's own list ("1"), which mean nothing to the person. */
export const withoutNumbers = (text: string) => text.replace(/(?:\n\s*\[?\d{1,2}\]?[ \t]*)+\s*$/, "")

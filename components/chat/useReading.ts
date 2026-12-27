"use client"

/**
 * Where a chat is scrolled to. A message goes to the top when it is sent, and its reply is written below it without moving
 * what is being read. Only someone who goes to the end themselves is taken along with the newest words.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { still } from "@/lib/motion"

/** Room above the message that is held at the top. */
const GAP = 32
/** With more than this under it, a button leads to the end. */
const NEAR = 80
/** Only this close to the end is it followed: someone reading near it is left alone. */
const AT_END = 8

/**
 * How far down to scroll to have a turn at the top. Of a long message only its last part stays, so its reply is in view.
 */
export const topFor = (turn: { top: number; height: number }, view: number) => Math.max(0, turn.top + Math.max(0, turn.height - view * 0.4) - GAP)

/** The room to leave under a chat of this height, so that it can be scrolled that far. */
export const roomFor = (top: number, view: number, height: number) => Math.max(0, top + view - height)

export function useReading(shown: boolean, news: unknown[]) {
  const scroll = useRef<HTMLDivElement>(null)
  /** all of the chat, with the room under it */
  const body = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const mode = useRef<"top" | "end" | "free">("end")
  const held = useRef<"mine" | "reply" | null>(null)
  const at = useRef(-1)
  const [below, setBelow] = useState(false)

  const settle = useCallback(() => {
    const el = scroll.current
    if (!el || !body.current || !room.current) return
    const turn = held.current ? [...body.current.querySelectorAll<HTMLElement>(`[data-turn=${held.current}]`)].at(-1) : undefined
    const top = turn ? topFor({ top: turn.offsetTop, height: turn.offsetHeight }, el.clientHeight) : 0
    const height = turn ? roomFor(top, el.clientHeight, body.current.offsetHeight - room.current.offsetHeight) : 0
    if (Math.abs(height - room.current.offsetHeight) >= 1) room.current.style.height = `${height}px`
    if (mode.current === "end") el.scrollTop = el.scrollHeight
    else if (mode.current === "top" && Math.abs(top - at.current) > 1) {
      // the first time it glides there; when the chat gets another width it is simply put back
      const glide = at.current < 0 && !still()
      at.current = top
      el.scrollTo({ top, behavior: glide ? "smooth" : "instant" })
    }
    setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > NEAR && height < 1)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps -- what is new in the chat
  useLayoutEffect(settle, [settle, shown, ...news])
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el || !body.current) return
    const sizes = new ResizeObserver(settle)
    sizes.observe(el)
    sizes.observe(body.current)
    // from the first move of their own, where it is scrolled to is theirs
    const theirs = () => {
      if (mode.current === "top") mode.current = "free"
    }
    const moves = ["wheel", "touchmove", "pointerdown", "keydown"] as const
    for (const m of moves) el.addEventListener(m, theirs, { passive: true })
    return () => {
      sizes.disconnect()
      for (const m of moves) el.removeEventListener(m, theirs)
    }
  }, [settle, shown])

  const onScroll = useCallback(() => {
    const el = scroll.current
    if (!el) return
    const left = el.scrollHeight - el.scrollTop - el.clientHeight
    const spare = room.current?.offsetHeight ?? 0
    setBelow(left > NEAR && spare < 1)
    if (mode.current !== "top") mode.current = left < AT_END && spare < 1 ? "end" : "free"
  }, [])

  /** Puts the newest message, or the newest reply, at the top and keeps it there. */
  const hold = useCallback((what: "mine" | "reply") => {
    held.current = what
    mode.current = "top"
    at.current = -1
  }, [])
  const toEnd = useCallback(() => {
    held.current = null
    mode.current = "end"
    settle()
  }, [settle])

  return { scroll, body, room, below, onScroll, hold, toEnd }
}

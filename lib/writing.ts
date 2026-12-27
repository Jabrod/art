import type { ChatMessage } from "@/lib/store"

/**
 * Replies being written right now, by chat. A reply goes on when its chat is left for another screen,
 * so the chat, opened again, picks it up from here.
 */
interface Writing {
  messages: ChatMessage[]
  stop: () => void
}
interface Follower {
  now(messages: ChatMessage[]): void
  end(messages: ChatMessage[]): void
}
const going = new Map<string, Writing>()
const followers = new Map<string, Set<Follower>>()

export const writingIn = (id: string) => going.get(id)

export function beginWriting(id: string, messages: ChatMessage[], stop: () => void) {
  going.set(id, { messages, stop })
  followers.get(id)?.forEach((f) => f.now(messages))
}

export function tellWriting(id: string, messages: ChatMessage[]) {
  const w = going.get(id)
  if (!w) return
  w.messages = messages
  followers.get(id)?.forEach((f) => f.now(messages))
}

export function endWriting(id: string) {
  const w = going.get(id)
  if (!w) return
  going.delete(id)
  followers.get(id)?.forEach((f) => f.end(w.messages))
}

/** Hears a chat's reply as it is written, from what there is of it already. */
export function followWriting(id: string, f: Follower) {
  const all = followers.get(id) ?? new Set()
  followers.set(id, all.add(f))
  const w = going.get(id)
  if (w) f.now(w.messages)
  return () => {
    all.delete(f)
    if (!all.size && followers.get(id) === all) followers.delete(id)
  }
}

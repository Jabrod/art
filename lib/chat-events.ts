import type { ChatEvent } from "@/lib/store"

/** A reply is plain text. What happens on the way to it arrives between the words, one line of JSON after this mark. */
export const EVENT = "\u001e"

/** Sorts a stream into words and events, wherever the network cuts it. */
export function splitEvents(onText: (t: string) => void, onEvent: (e: ChatEvent) => void) {
  let held = ""
  return (chunk: string) => {
    held += chunk
    for (;;) {
      const at = held.indexOf(EVENT)
      const text = at < 0 ? held : held.slice(0, at)
      if (text) onText(text)
      if (at < 0) {
        held = ""
        return
      }
      const end = held.indexOf("\n", at)
      if (end < 0) {
        held = held.slice(at)
        return
      }
      try {
        onEvent(JSON.parse(held.slice(at + 1, end)))
      } catch {
        // not one of ours
      }
      held = held.slice(end + 1)
    }
  }
}

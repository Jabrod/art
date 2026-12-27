import type { MouseEvent } from "react"
import { BASE } from "@/lib/app-state"

/** From a chat (or a new one) to another chat needs nothing from the server, so only the address changes. False anywhere else. */
export function goToChat(path: string) {
  const at = window.location.pathname
  if (at !== BASE && !at.startsWith(`${BASE}/c/`)) return false
  const to = path === "/" ? BASE : BASE + path
  if (at !== to) window.history.pushState(null, "", to)
  return true
}

/** For a link to a chat. A click that asks for a new tab keeps it. */
export const chatLink = (path: string) => (e: MouseEvent) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (goToChat(path)) e.preventDefault()
}

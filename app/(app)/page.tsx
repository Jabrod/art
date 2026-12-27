"use client"

import { usePathname } from "next/navigation"
import { useState } from "react"
import { ChatView } from "@/components/chat/ChatView"
import { useApp } from "@/lib/app-state"

/**
 * New chat. Sending the first message moves the address to /c/<id> with history.replaceState, so this
 * view stays mounted while the reply streams. "New chat" bumps chatNonce to start over.
 *
 * To the router that address is still this page, so Back and Forward land here with a chat's address:
 * then the chat is what shows, not a new one.
 */
export default function NewChatPage() {
  const nonce = useApp((s) => s.chatNonce)
  const path = usePathname()
  const asked = path.startsWith("/c/") ? path.slice(3) : undefined
  /** the chat started in the view on screen */
  const [started, setStarted] = useState<string>()
  const [shown, setShown] = useState(asked)
  const [was, setWas] = useState({ nonce, path })
  if (was.nonce !== nonce || was.path !== path) {
    setWas({ nonce, path })
    if (was.nonce !== nonce) {
      setStarted(undefined)
      setShown(undefined)
    } else setShown(asked === started ? undefined : asked)
  }
  return shown ? <ChatView key={shown} chatId={shown} /> : <ChatView key={`new-${nonce}`} onStart={setStarted} />
}

"use client"

import { usePathname } from "next/navigation"
import { useState } from "react"
import { ChatView } from "@/components/chat/ChatView"
import { useApp } from "@/lib/app-state"

/**
 * The chat the address names, or a new one. Going from chat to chat only changes the address (lib/go.ts), and so does
 * sending the first message of a new chat: that view stays mounted while the reply streams into it.
 * "New chat" bumps chatNonce to start over.
 */
export function Chats() {
  const nonce = useApp((s) => s.chatNonce)
  const path = usePathname()
  const asked = path.startsWith("/c/") ? path.slice(3) : undefined
  /** the chat started in the new-chat view on screen */
  const [started, setStarted] = useState<string>()
  const [shown, setShown] = useState(asked)
  const [was, setWas] = useState({ nonce, path })
  if (was.nonce !== nonce || was.path !== path) {
    setWas({ nonce, path })
    const fresh = was.nonce !== nonce
    if (fresh || !asked || asked !== started) {
      setStarted(undefined)
      setShown(fresh ? undefined : asked)
    }
  }
  return shown ? <ChatView key={shown} chatId={shown} /> : <ChatView key={`new-${nonce}`} onStart={setStarted} />
}

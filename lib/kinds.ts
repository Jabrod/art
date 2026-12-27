import { AudioLines, Clapperboard, Image as ImageIcon, MessageCircle } from "lucide-react"
import type { MediaKind } from "@/lib/board"

/** What the composer can make: a chat reply, or one kind of media. Its colour is data-kind (globals.css). */
export type StudioKind = "chat" | MediaKind
export const STUDIO_KINDS: StudioKind[] = ["chat", "image", "video", "audio"]

export const KIND: Record<StudioKind, { label: string; title: string; plural: string; placeholder: string; icon: typeof ImageIcon }> = {
  chat: { label: "Chat", title: "What are we making?", plural: "chats", placeholder: "Ask, plan, design or build anything", icon: MessageCircle },
  image: { label: "Image", title: "Make an image", plural: "images", placeholder: "Describe the image", icon: ImageIcon },
  video: { label: "Video", title: "Make a video", plural: "videos", placeholder: "Describe the shot", icon: Clapperboard },
  audio: { label: "Voice", title: "Make a voiceover", plural: "voiceovers", placeholder: "Write the words to speak", icon: AudioLines },
}

/** Where each part of the studio sits in the colour system. */
export type Room = StudioKind | "board" | "edit" | "library"
export const roomFor = (path: string): Room =>
  path.startsWith("/image") ? "image"
  : path.startsWith("/video") ? "video"
  : path.startsWith("/voice") ? "audio"
  : path.startsWith("/editor") ? "edit"
  : path.startsWith("/boards") || path.startsWith("/b/") ? "board"
  : path.startsWith("/library") ? "library"
  : "chat"

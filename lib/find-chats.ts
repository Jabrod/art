import type { Chat } from "@/lib/store"

/**
 * The chats a search shows, newest first: those whose title has the words, at once, and those the server found by words
 * inside their messages, once its answer is for these words. A chat in the list shows as it is there, with its newest name.
 */
export function findChats(chats: Chat[], words: string, found: { q: string; chats: Chat[] } | null): Chat[] {
  if (!words) return chats
  const w = words.toLowerCase()
  const by = new Map(chats.filter((c) => c.title.toLowerCase().includes(w)).map((c) => [c.id, c]))
  if (found?.q === words) for (const c of found.chats) by.set(c.id, chats.find((x) => x.id === c.id) ?? c)
  return [...by.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

import { describe, expect, it } from "vitest"
import { findChats } from "@/lib/find-chats"

const chat = (id: string, title: string, day: number) => ({ id, title, model: "m", boardId: null, updatedAt: `2026-12-${day}T00:00:00Z` })
const chats = [chat("a", "Coffee poster", 27), chat("b", "Kiln names", 26), chat("c", "coffee menu", 20)]
const ids = (l: { id: string }[]) => l.map((c) => c.id)

describe("searching chats", () => {
  it("shows everything without words, and title matches at once", () => {
    expect(findChats(chats, "", null)).toBe(chats)
    expect(ids(findChats(chats, "COFFEE", null))).toEqual(["a", "c"])
  })
  it("adds what the server found, once each, newest first, with the newest name", () => {
    const found = { q: "coffee", chats: [chat("b", "Old name", 26), chat("a", "Coffee poster", 27), chat("z", "From last year", 11)] }
    const list = findChats(chats, "coffee", found)
    expect(ids(list)).toEqual(["a", "b", "c", "z"])
    expect(list[1].title).toBe("Kiln names")
  })
  it("leaves out an answer to other words", () => {
    expect(ids(findChats(chats, "coffee", { q: "cof", chats: [chats[1]] }))).toEqual(["a", "c"])
  })
})

import { describe, expect, it } from "vitest"
import { answered } from "@/lib/store/remote"
import { lasted } from "@/components/chat/Steps"
import type { ChatMessage } from "@/lib/store"
import { breaks, sheetsIn } from "@/lib/word-pages"

const lines = (heights: number[], keep: number[] = []) => {
  let y = 0
  return heights.map((h, i) => ({ top: y, bottom: (y += h), keep: keep.includes(i) }))
}

describe("pages of a Word file", () => {
  it("starts a page where the next paragraph no longer fits", () => {
    expect(breaks(lines([40, 40, 40, 40, 40]), 100)).toEqual([0, 2, 4])
    expect(breaks(lines([40, 40]), 100)).toEqual([0])
    expect(breaks([], 100)).toEqual([0])
  })
  it("keeps a heading with what follows it", () => {
    expect(breaks(lines([40, 40, 20, 40, 40], [2]), 100)).toEqual([0, 2])
  })
  it("gives something taller than a page its own page, and ends", () => {
    expect(breaks(lines([40, 300, 40]), 100)).toEqual([0, 1, 2])
    expect(breaks(lines([40, 40, 40], [0, 1, 2]), 50)).toEqual([0, 1, 2])
  })
})

it("splits a workbook into its sheets", () => {
  expect(sheetsIn("[Sheet Budget]\nItem,Cost\nRent,900\n\n[Sheet Notes [2]]\nHi")).toEqual([
    { name: "Budget", csv: "Item,Cost\nRent,900" },
    { name: "Notes [2]", csv: "Hi" },
  ])
  expect(sheetsIn("a,b")).toEqual([{ name: "Sheet", csv: "a,b" }])
  expect(sheetsIn("")).toEqual([])
})

describe("a reply whose stream stalled", () => {
  const at = (role: "user" | "assistant", s: number) => ({ id: `${role}${s}`, role, content: "", createdAt: new Date(s * 1000).toISOString() }) as ChatMessage
  it("is the one saved after the message was sent", () => {
    expect(answered([at("user", 100), at("assistant", 104)], 100_000)?.id).toBe("assistant104")
  })
  it("is never the answer before it, or a message still unanswered", () => {
    expect(answered([at("user", 80), at("assistant", 90)], 100_000)).toBeNull()
    expect(answered([at("assistant", 90), at("user", 100)], 100_000)).toBeNull()
    expect(answered([], 100_000)).toBeNull()
    expect(answered([at("assistant", 104)], NaN)).toBeNull()
  })
})

it("says how long something has taken", () => {
  expect([0, 999, 61_000, 716_000, 3_720_000].map(lasted)).toEqual(["0s", "0s", "1m 1s", "11m 56s", "1h 2m"])
})

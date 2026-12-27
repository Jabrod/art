import { describe, expect, it } from "vitest"
import { roomFor, topFor } from "@/components/chat/useReading"

describe("where a sent message is held", () => {
  it("stays put when it is the first of the chat", () => expect(topFor({ top: 32, height: 44 }, 600)).toBe(0))
  it("goes to the top, with a little room above", () => expect(topFor({ top: 1_000, height: 44 }, 600)).toBe(968))
  it("shows only the last part of a long one, so the reply is in view", () => expect(topFor({ top: 1_000, height: 1_240 }, 600)).toBe(1_968))
  it("leaves just enough room under a short reply, and none under a long one", () => {
    expect(roomFor(968, 600, 1_100)).toBe(468)
    expect(roomFor(968, 600, 5_000)).toBe(0)
  })
})

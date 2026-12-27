import { describe, expect, it } from "vitest"
import type { ChatMessage } from "@/lib/store"
import { beginWriting, endWriting, followWriting, tellWriting, writingIn } from "@/lib/writing"

const m = (content: string) => [{ id: "a", role: "assistant", content, createdAt: "" }] as ChatMessage[]

describe("a reply being written", () => {
  it("is picked up by a chat opened halfway, to its end", () => {
    const heard: string[] = []
    beginWriting("c1", m("He"), () => heard.push("stopped"))
    tellWriting("c1", m("Hello"))
    const leave = followWriting("c1", { now: (x) => heard.push(x[0].content), end: (x) => heard.push(`end ${x[0].content}`) })
    tellWriting("c1", m("Hello there"))
    writingIn("c1")?.stop()
    endWriting("c1")
    tellWriting("c1", m("late"))
    leave()
    expect(heard).toEqual(["Hello", "Hello there", "stopped", "end Hello there"])
    expect(writingIn("c1")).toBeUndefined()
  })
  it("says nothing to a chat that was left, or to another chat", () => {
    const heard: string[] = []
    const f = { now: () => heard.push("now"), end: () => heard.push("end") }
    const leave = followWriting("c2", f)
    followWriting("c3", f)
    leave()
    beginWriting("c2", m("x"), () => {})
    endWriting("c2")
    expect(heard).toEqual([])
  })
})

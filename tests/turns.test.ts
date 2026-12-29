import { expect, test } from "vitest"
import { pieces, summary, withoutNumbers } from "@/lib/turns"

const s = (id: string, at?: number) => ({ id, at })

test("work goes between the words, where it was done", () => {
  const text = "First the files. Then I run it. Done."
  const { pieces: p, rest } = pieces(text, [s("a", 16), s("b", 16), s("c", 31)])
  expect(p.map((x) => [x.text, x.steps.map((y) => y.id)])).toEqual([["First the files.", ["a", "b"]], [" Then I run it.", ["c"]]])
  expect(rest).toBe(" Done.")
  expect(p.map((x) => x.text).join("") + rest).toBe(text)
})

test("steps of an older reply, with no place, come before its words", () => {
  const { pieces: p, rest } = pieces("Hello", [s("a"), s("b")])
  expect(p).toEqual([{ text: "", steps: [s("a"), s("b")] }])
  expect(rest).toBe("Hello")
})

test("a code block is never cut, and no text is lost", () => {
  const text = "Look:\n```py\nx = 1\ny = 2\n```\nThere."
  const { pieces: p, rest } = pieces(text, [s("a", 0), s("b", 18), s("c", 9999)])
  expect(p.map((x) => x.text).join("") + rest).toBe(text)
  for (const x of p) expect((x.text.match(/```/g)?.length ?? 0) % 2).toBe(0)
})

test("what was done, in words", () => {
  const f = (tool: string, text: string) => ({ tool, text })
  expect(summary([f("file", "a"), f("file", "b"), f("file", "a"), f("run", "x")])).toBe("Wrote 2 files, ran a command")
  expect(summary([f("app", "x")])).toBe("Used your apps")
  expect(summary([f("other", "x"), f("other", "y")])).toBe("2 steps")
})

test("the numbers of the pictures a reply brings are left out of its words", () => {
  expect(withoutNumbers("Here it is:\n\n1")).toBe("Here it is:")
  expect(withoutNumbers("Here they are:\n\n[2]\n3\n")).toBe("Here they are:")
  expect(withoutNumbers("1. Red\n2. Blue")).toBe("1. Red\n2. Blue")
  expect(withoutNumbers("Made in\n\n2027")).toBe("Made in\n\n2027")
  expect(withoutNumbers("12")).toBe("12")
})

import { expect, test } from "vitest"
import { pulled, settle, Wheel } from "@/lib/slide"

test("a drag goes on past a fifth of the way, or with a flick, and never where there is nothing", () => {
  expect(settle(-300, 0, 1000, true, true)).toBe(1)
  expect(settle(300, 0, 1000, true, true)).toBe(-1)
  expect(settle(-120, 0, 1000, true, true)).toBe(0)
  expect(settle(-60, -0.9, 1000, true, true)).toBe(1)
  expect(settle(-400, 0.9, 1000, true, true)).toBe(0) // flicked back
  expect(settle(-600, -2, 1000, true, false)).toBe(0)
  expect(settle(600, 2, 1000, false, true)).toBe(0)
})

test("the edge gives a little, and no more", () => {
  expect(pulled(-200, true, true)).toBe(-200)
  expect(pulled(-200, true, false)).toBeCloseTo(-56)
  expect(pulled(5000, false, true)).toBe(90)
})

const push = (w: Wheel, turns: [number, number][], sideways = false) => turns.reduce((n, [at, d]) => n + w.turn(sideways ? d : 0, sideways ? 0 : d, at), 0)

test("each notch of a mouse wheel is a step", () => {
  for (const size of [66.7, 80, 100, 120]) expect(push(new Wheel(), [[0, size], [400, size], [800, size]])).toBe(3)
  expect(push(new Wheel(), [[0, 100], [400, -100]])).toBe(0)
  const firefox = new Wheel()
  expect([firefox.turn(0, 3, 0, 1), firefox.turn(0, -3, 500, 1)]).toEqual([1, -1])
})

test("one push on a trackpad is one step, however long it runs on", () => {
  const swipe: [number, number][] = Array.from({ length: 70 }, (_, i) => [i * 16, i < 5 ? 20 + i * 25 : 120 * 0.94 ** (i - 5)])
  expect(push(new Wheel(), swipe, true)).toBe(1)
  expect(push(new Wheel(), [...swipe, ...swipe.map(([t, d]): [number, number] => [t + 1400, d])], true)).toBe(2)
  expect(push(new Wheel(), [[0, 3], [16, 4], [32, 2]])).toBe(0)
})

test("a wheel spun without stopping goes on, at a pace that can be followed", () => {
  const n = push(new Wheel(), Array.from({ length: 30 }, (_, i) => [i * 50, 100]))
  expect(n).toBeGreaterThanOrEqual(3)
  expect(n).toBeLessThanOrEqual(5)
})

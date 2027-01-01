import { expect, test } from "vitest"
import { landing, moved, shifts } from "@/lib/tabs"

/** four of 100 with 4 between them */
const row = [0, 104, 208, 312].map((left) => ({ left, width: 100 }))

test("a tab moves and the others keep their order", () => {
  expect(moved(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"])
  expect(moved(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"])
})

test("a tab passes the next one once it covers half of it", () => {
  expect(landing(row, 1, 0)).toBe(1)
  expect(landing(row, 1, 50)).toBe(1)
  expect(landing(row, 1, 60)).toBe(2)
  expect(landing(row, 1, 999)).toBe(3)
  expect(landing(row, 1, -50)).toBe(1)
  expect(landing(row, 1, -60)).toBe(0)
  expect(landing(row, 3, -999)).toBe(0)
  expect(landing([row[0]], 0, 40)).toBe(0)
})

test("the tabs in between make room, and nothing jumps when it is let go", () => {
  const wide = [{ left: 0, width: 80 }, { left: 84, width: 150 }, { left: 238, width: 100 }]
  for (const places of [row, wide])
    for (let from = 0; from < places.length; from++)
      for (let to = 0; to < places.length; to++) {
        const by = shifts(places, from, to)
        // where each stands at the end is where the new row draws it
        let left = 0
        for (const i of moved(places.map((_, n) => n), from, to)) {
          expect(places[i].left + by[i]).toBe(left)
          left += places[i].width + 4
        }
      }
})

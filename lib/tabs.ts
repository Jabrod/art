/** The order of the tabs beside a chat, and where one lands that is dragged. */

/** The tabs as the person put them; ones they never moved stay where they came, after those. */
export function inOrder<T extends { id: string }>(tabs: T[], order: string[]): T[] {
  const at = new Map(order.map((id, i) => [id, i]))
  return [...tabs].sort((a, b) => (at.get(a.id) ?? order.length) - (at.get(b.id) ?? order.length))
}

export function moved<T>(all: T[], from: number, to: number): T[] {
  const next = [...all]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export interface Place {
  left: number
  width: number
}

/** The place a tab takes when it is let go `by` pixels from its own: it passes a neighbour once it covers half of it. */
export function landing(places: Place[], from: number, by: number): number {
  const me = places[from]
  const left = me.left + by
  const right = left + me.width
  let to = from
  while (to < places.length - 1 && right > places[to + 1].left + places[to + 1].width / 2) to++
  if (to === from) while (to > 0 && left < places[to - 1].left + places[to - 1].width / 2) to--
  return to
}

/** How far each tab stands from its own place while the one at `from` is over `to`. */
export function shifts(places: Place[], from: number, to: number): number[] {
  if (from === to) return places.map(() => 0)
  const me = places[from]
  const side = to > from ? places[from + 1] : places[from - 1]
  const gap = to > from ? side.left - (me.left + me.width) : me.left - (side.left + side.width)
  const step = me.width + gap
  return places.map((p, i) => {
    if (i === from) return to > from ? places[to].left + places[to].width - me.width - me.left : places[to].left - me.left
    if (i > from && i <= to) return -step
    if (i < from && i >= to) return step
    return 0
  })
}

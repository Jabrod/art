/** The Jabrod mark as what it is a picture of: a six-sided block seen from a little above, without the edges behind it. */
export const MARK = { width: 67, height: 72 }
const R = 30.5
const TOP = 17.5
const TILT = 0.54
const TALL = 37

/** Its lines when it has turned by `angle` (radians) on its upright axis. At 0 it is the logo. */
export function markPath(angle: number) {
  const n = (v: number) => v.toFixed(2)
  const corner = (i: number) => angle + (i * Math.PI) / 3
  const at = (i: number, down = 0) => `${n(MARK.width / 2 + R * Math.cos(corner(i)))} ${n(TOP + R * TILT * Math.sin(corner(i)) + down)}`
  let d = `M${[0, 1, 2, 3, 4, 5].map((i) => at(i)).join("L")}Z`
  for (let i = 0; i < 6; i++) {
    // a side that faces away is behind the block
    if (Math.sin(corner(i + 0.5)) > 1e-6) d += `M${at(i)}L${at(i, TALL)}L${at(i + 1, TALL)}L${at(i + 1)}`
  }
  return d
}

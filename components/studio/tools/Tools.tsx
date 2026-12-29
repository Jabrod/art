"use client"

/** The tools that change a picture, for wherever it is open: full screen, or beside a chat. */
import { uploadAll } from "@/lib/library"
import type { EditRequest, EditTool, LibraryAsset } from "@/lib/store"
import { Adjust } from "./Adjust"
import { Expand } from "./Expand"
import { Mark } from "./Mark"
import { Paint } from "./Paint"
import { Resize } from "./Resize"

export type Tool = "mark" | "comment" | "erase" | "paint" | "expand" | "resize" | "adjust"
export const NAMES: Record<Tool, string> = { mark: "Mark up", comment: "Comment", erase: "Erase", paint: "Replace", expand: "Expand", resize: "Resize", adjust: "Adjust" }
/** These draw the picture themselves, in the whole space. */
export const own = (tool: Tool | null) => tool === "expand" || tool === "resize" || tool === "adjust"

/** What an edit is called where it is kept. */
export const saidOf = (req: Omit<EditRequest, "image">) =>
  req.prompt || (req.size ? `Resize to ${req.size.width} × ${req.size.height}` : { fill: "Replace a part", erase: "Erase a part", cutout: "Remove the background", expand: "Expand", upscale: "Enlarge to 4K", mark: "Change what is marked" }[req.tool])

interface Props {
  tool: Tool
  asset: LibraryAsset
  url: string
  width: number
  height: number
  /** the picture as shown, and the space around it */
  frame: HTMLElement | null
  area: HTMLElement | null
  prices?: Partial<Record<EditTool, number>>
  onGo: (req: Omit<EditRequest, "image">) => void
  /** a version finished in the browser, now in the Library */
  onKept: (made: LibraryAsset, what: string) => void
}

export function ToolPanel({ tool, asset, url, width, height, frame, area, prices, onGo, onKept }: Props) {
  const ratio = width / height
  const keep = async (file: File) => {
    const [made] = await uploadAll([file])
    if (made) onKept({ ...made, from: asset.id }, tool === "resize" ? `Resize to ${made.width} × ${made.height}` : NAMES[tool])
  }
  if (tool === "mark" || tool === "comment") return frame && <Mark key={tool} stage={frame} asset={asset} url={url} ratio={ratio} price={prices?.mark} comment={tool === "comment"} onGo={onGo} onSave={keep} />
  if (tool === "paint" || tool === "erase") return frame && prices?.fill !== undefined && prices.erase !== undefined && <Paint key={tool} stage={frame} ratio={ratio} prices={{ fill: prices.fill, erase: prices.erase }} erase={tool === "erase"} onGo={onGo} />
  if (tool === "expand") return area && prices?.expand !== undefined && <Expand area={area} url={url} width={width} height={height} price={prices.expand} onGo={onGo} />
  if (tool === "resize") return area && <Resize area={area} asset={asset} url={url} width={width} height={height} price={prices?.expand} onGo={onGo} onSave={keep} />
  return area && <Adjust area={area} asset={asset} url={url} onSave={keep} />
}

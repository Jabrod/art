/** What the Images or Videos page asked the assistant to make, on its way to a new chat. */
import { SAME } from "@/lib/maker"
import type { MakeRequest } from "@/lib/making"
import { useMaterials } from "@/lib/materials"
import type { ChatFile, Want } from "@/lib/store"

export interface Handoff {
  text: string
  files?: ChatFile[]
  want?: Want
}

let waiting: Handoff | null = null
export const handOver = (h: Handoff) => void (waiting = h)
export const takeOver = () => {
  const h = waiting
  waiting = null
  return h
}

/** The composer's request as a message to the assistant: the words, the pictures given with it, and what was picked. */
export function asMessage(text: string, { request, aspect }: { request: MakeRequest; aspect?: string }): Handoff {
  const { refs, start, end } = useMaterials.getState()
  const given = request.kind === "image" ? refs : request.kind === "video" ? [...start, ...end] : []
  const files = given.flatMap((p): ChatFile[] => (p.asset ? [{ kind: "image", name: p.asset.name || "Picture", assetId: p.asset.id, url: p.asset.url }] : []))
  const want: Want | undefined =
    request.kind === "image"
      ? { kind: "image", model: request.req.model, aspect: aspect === SAME ? undefined : aspect, quality: request.req.quality }
      : request.kind === "video"
        ? { kind: "video", model: request.req.model, aspect, seconds: request.req.seconds, resolution: request.req.resolution, sound: request.req.audio }
        : undefined
  return { text, ...(files.length && { files }), want }
}

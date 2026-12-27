import { ARTWORK } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"
import { AppArt, Boat, Clouds, CodeArt, DocArt, PageArt, Rain, Road, SheetArt, SlidesArt, Voice } from "./SuggestionArt"

interface Suggestion {
  /** what fills the composer */
  text: string
  art?: React.ReactNode
  picture?: string
}

const said = (art: React.ReactNode, text: string): Suggestion => ({ art, text })

/** Things to try, for each kind, typed out in the empty composer (Typed.tsx). */
export const SUGGESTIONS: Record<StudioKind, Suggestion[]> = {
  chat: [
    { art: <AppArt />, text: "Build an app that splits a bill between friends, with a tip slider" },
    { art: <PageArt />, text: "Design a web page for a neighbourhood bakery" },
    { art: <DocArt />, text: "Write a one-page launch plan for a small product, as a document" },
    { art: <SlidesArt />, text: "Make slides that pitch a neighbourhood bakery to a landlord" },
    { art: <SheetArt />, text: "Make a spreadsheet of a monthly budget for two people sharing a flat" },
    { art: <CodeArt />, text: "Write a Python program that reads a CSV of sales and prints the total for each month" },
  ],
  image: ARTWORK.map((a) => ({ text: a.prompt, picture: a.src })),
  video: [said(<Clouds />, "Slow push over clouds at dusk"), said(<Road />, "One red car on a desert road at sunset"), said(<Rain />, "Rain on a night street, seen from a window"), said(<Boat />, "A paper boat drifting down a stream, close up")],
  audio: [
    said(<Voice of={[18, 34, 62, 88, 70, 44, 80, 96, 58, 30, 52, 76, 40, 22]} />, "Every great story starts with a single frame."),
    said(<Voice of={[40, 72, 90, 52, 24, 12, 36, 84, 98, 74, 46, 60, 30, 14]} />, "Doors open at seven. Bring a friend."),
    said(<Voice of={[12, 22, 38, 50, 58, 50, 36, 16, 10, 24, 46, 62, 48, 20]} />, "Take a breath. Now begin again."),
    said(<Voice of={[60, 92, 74, 48, 82, 66, 28, 54, 88, 70, 90, 56, 34, 18]} />, "Good morning. Here is what's new today."),
  ],
}

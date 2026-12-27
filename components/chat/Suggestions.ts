import { ARTWORK } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"

/** Things to try, for each kind, typed out in the empty composer (Typed.tsx). */
export const SUGGESTIONS: Record<StudioKind, string[]> = {
  chat: [
    "Build an app that splits a bill between friends, with a tip slider",
    "Design a web page for a neighbourhood bakery",
    "Write a one-page launch plan for a small product, as a document",
    "Make slides that pitch a neighbourhood bakery to a landlord",
    "Make a spreadsheet of a monthly budget for two people sharing a flat",
    "Write a Python program that reads a CSV of sales and prints the total for each month",
  ],
  image: ARTWORK.map((a) => a.prompt),
  video: ["Slow push over clouds at dusk", "One red car on a desert road at sunset", "Rain on a night street, seen from a window", "A paper boat drifting down a stream, close up"],
  audio: ["Every great story starts with a single frame.", "Doors open at seven. Bring a friend.", "Take a breath. Now begin again.", "Good morning. Here is what's new today."],
}

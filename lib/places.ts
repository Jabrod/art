/** Where a picture or clip is going: its name as shown, its shape, and what the model is told so it reads well there. */
export interface Place {
  label: string
  shape: string
  /** only for one kind */
  kind?: "image" | "video"
  hint: string
}

const TALL = "Keep the subject in the middle, clear of the top and bottom edges where the app puts its buttons."

export const PLACES: Record<string, Place> = {
  "instagram-post": { label: "Instagram post", shape: "4:5", hint: "Made for an Instagram post: one clear subject that reads at phone size." },
  "instagram-story": { label: "Instagram story", shape: "9:16", hint: `Made for an Instagram story. ${TALL}` },
  reel: { label: "Instagram reel", shape: "9:16", kind: "video", hint: `Made for an Instagram reel. ${TALL}` },
  thumbnail: { label: "YouTube thumbnail", shape: "16:9", kind: "image", hint: "Made for a YouTube thumbnail: one big subject, strong contrast, clear at a small size, nothing important in the bottom right corner." },
  youtube: { label: "YouTube video", shape: "16:9", kind: "video", hint: "Made for a YouTube video." },
  short: { label: "YouTube Short", shape: "9:16", hint: `Made for a YouTube Short. ${TALL}` },
  linkedin: { label: "LinkedIn post", shape: "1:1", hint: "Made for a LinkedIn post: clean, one clear idea, easy to read at phone size." },
  x: { label: "X post", shape: "16:9", hint: "Made for an X post: one clear subject that reads in a small preview." },
  facebook: { label: "Facebook post", shape: "4:5", hint: "Made for a Facebook post: one clear subject that reads at phone size." },
  pinterest: { label: "Pinterest pin", shape: "2:3", kind: "image", hint: "Made for a Pinterest pin: tall, with one clear subject." },
  whatsapp: { label: "WhatsApp status", shape: "9:16", hint: `Made for a WhatsApp status. ${TALL}` },
}
export const placesFor = (kind: "image" | "video") => Object.entries(PLACES).filter(([, p]) => !p.kind || p.kind === kind)
/** The place picked, when this kind has it. */
export const placeOf = (kind: "image" | "video", id: string): Place | undefined => (PLACES[id] && (!PLACES[id].kind || PLACES[id].kind === kind) ? PLACES[id] : undefined)

const of = (shape: string) => {
  const [w, h] = shape.split(":").map(Number)
  return Math.log(w / h)
}
/** The shape a model has that is closest to the one wanted. */
export const nearestShape = (shapes: string[], wanted: string) => (shapes.includes(wanted) ? wanted : [...shapes].sort((a, b) => Math.abs(of(a) - of(wanted)) - Math.abs(of(b) - of(wanted)))[0])

const MARK = "\n\nFormat: "
export const placed = (prompt: string, place?: Place) => (place ? `${prompt}${MARK}${place.hint}` : prompt)
/** A prompt as the person wrote it. */
export const plain = (prompt = "") => prompt.split(MARK)[0]

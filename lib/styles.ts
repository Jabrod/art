/** Looks to give an image: the name as shown, and the words that go after the prompt. */
export const STYLES: Record<string, string> = {
  Photo: "natural photograph, real light, true colours, fine detail",
  Cinematic: "cinematic film still, dramatic light, shallow depth of field, rich colour grade",
  Product: "clean studio product photograph, soft even light, crisp edges, plain backdrop",
  Poster: "screen-printed poster, bold flat shapes, few colours, strong composition",
  Illustration: "editorial illustration, confident shapes, limited palette, subtle grain",
  Watercolour: "loose watercolour on textured paper, soft edges, visible washes",
  "Oil painting": "oil painting, thick visible brushwork, layered colour",
  Anime: "hand-drawn anime film frame, clean lines, painted background",
  "3D": "polished 3D render, soft global light, rounded forms, smooth materials",
  Clay: "handmade clay model, fingerprints and soft studio light, miniature set",
  "Pixel art": "detailed pixel art, crisp pixels, limited palette",
  "Line art": "fine black ink line drawing on white, no shading",
}

const MARK = "\n\nStyle: "
export const styled = (prompt: string, style: string) => (STYLES[style] ? `${prompt}${MARK}${STYLES[style]}.` : prompt)
/** A prompt as the person wrote it. */
export const plain = (prompt = "") => prompt.split(MARK)[0]

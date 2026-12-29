/**
 * Things to make, shown as cards on the Images and Videos pages. Pressing one puts its prompt in the box, with
 * the subject selected so typing replaces it. Each picture and clip was made in the Studio with that prompt.
 */
export interface Design {
  id: string
  name: string
  tab: "Holiday" | "Restyle" | "Design" | "Visualise" | "Animate"
  featured?: true
  /** a clip, with its first frame as the picture */
  film?: true
  subject: string
  /** what follows the subject */
  look: string
  shape?: string
  /** a key of PLACES */
  place?: string
}

export const TABS = ["Featured", "Holiday", "Restyle", "Design", "Visualise", "Animate"] as const
export type DesignTab = (typeof TABS)[number]

export const DESIGNS: Design[] = [
  { id: "scrapbook", name: "Scrapbook", tab: "Design", featured: true, subject: "A bicycle at a flower stall", look: "as a torn-paper scrapbook collage: rough white torn edges, strips of masking tape, layered coloured paper on a dark plum background, soft shadows", shape: "3:4" },
  { id: "screen-print", name: "Screen print", tab: "Design", featured: true, subject: "A busy night market", look: "as a screen-printed poster: big flat shapes, three inks of tomato red, marigold and deep green, inks slightly out of line, visible paper grain", shape: "3:4" },
  { id: "product", name: "Product shot", tab: "Design", featured: true, subject: "A glass perfume bottle", look: "photographed on wet black stone, one hard light from the side, water drops, long reflection, room above for a headline", shape: "4:5" },
  { id: "exhibition", name: "Exhibition", tab: "Design", subject: "A show of concrete buildings called MASS", look: "as an exhibition poster: huge tight black letters, a coarse black and white halftone photograph, silver-grey paper with one block of orange", shape: "3:4" },
  { id: "thumbnail", name: "Thumbnail", tab: "Design", subject: "A giant street-food dosa on a hot pan", look: "very close, steam rising, bright rim light on a dark background, with the words BEST IN TOWN in thick white letters above it", place: "thumbnail" },
  { id: "quote", name: "Quote card", tab: "Design", subject: "The words START BEFORE YOU ARE READY", look: "set large in heavy condensed letters, cream on brick red paper, a hand-drawn underline, lots of empty space", place: "instagram-post" },

  { id: "gold-lines", name: "Gold lines", tab: "Holiday", featured: true, subject: "The words HAPPY NEW YEAR 2027", look: "on a deep maroon card covered in fine gold engraved lines, one huge starburst with hundreds of long thin rays filling the card, small spaced letters in the middle", shape: "3:4" },
  { id: "snow-globe", name: "Snow globe", tab: "Holiday", subject: "A tiny mountain village at night", look: "inside a glass snow globe on a wooden shelf, warm lit windows, snow swirling, soft blurred lights behind", shape: "3:4" },
  { id: "paper-cut", name: "Paper cut", tab: "Holiday", featured: true, subject: "Reindeer in a pine forest", look: "as layered cut paper, ten sheets deep, lit from behind, from dark green in front to pale cream at the back", shape: "3:4" },
  { id: "fireworks", name: "Fireworks", tab: "Holiday", subject: "A river city at midnight on New Year's Eve", look: "as a long-exposure photograph, gold fireworks reflected in the water, people on a bridge as small dark shapes", shape: "3:4" },

  { id: "clay", name: "Clay", tab: "Restyle", featured: true, subject: "A corgi riding a scooter", look: "as a handmade clay model with visible fingerprints, a small paper street behind, soft studio light", shape: "3:4" },
  { id: "watercolour", name: "Watercolour", tab: "Restyle", subject: "A harbour with blue boats", look: "as a loose watercolour on rough paper, soft edges, washes running into each other, unpainted white edges", shape: "3:4" },
  { id: "anime", name: "Anime", tab: "Restyle", subject: "A train crossing a flooded field at sunset", look: "as a hand-drawn anime film frame, painted clouds, clean lines, warm light on the water", shape: "3:4" },
  { id: "oil", name: "Oil paint", tab: "Restyle", subject: "Sunflowers in a tin jug", look: "as an oil painting with thick visible brush strokes, heavy layers of yellow and green, dark background", shape: "3:4" },
  { id: "pixel", name: "Pixel art", tab: "Restyle", subject: "A ramen shop on a rainy night", look: "as 16-bit pixel art from an old video game, big square pixels, sixteen colours, neon signs in the puddles", shape: "3:4" },
  { id: "ink", name: "Ink", tab: "Restyle", subject: "An old lighthouse in a storm", look: "as a fine black ink drawing on white paper, close parallel lines for the shading, no colour", shape: "3:4" },

  { id: "cutaway", name: "Cutaway", tab: "Visualise", featured: true, subject: "A three-floor bookshop", look: "as an isometric cutaway miniature, the front wall removed, tiny shelves, stairs and lamps in every room, plain warm background", shape: "3:4" },
  { id: "exploded", name: "Exploded view", tab: "Visualise", subject: "A film camera", look: "taken apart, every part floating in order above the next, sharp studio photograph, pale grey background", shape: "3:4" },
  { id: "infographic", name: "Infographic", tab: "Visualise", subject: "How coffee gets from farm to cup", look: "as a clear infographic in five numbered steps from top to bottom, simple drawings, short labels, cream background with green and brown", shape: "3:4" },
  { id: "map", name: "Travel map", tab: "Visualise", subject: "A weekend in Jaipur", look: "as an illustrated map seen from above, small painted landmarks, winding roads, terracotta pink and teal, hand-lettered place names", shape: "3:4" },

  { id: "rain", name: "Rain rolls in", tab: "Animate", film: true, subject: "Monsoon clouds over a hillside city at dusk", look: "clouds roll towards the camera, lights come on in the houses, rain begins to fall" },
  { id: "stop-motion", name: "Stop motion", tab: "Animate", film: true, subject: "A clay corgi riding a scooter down a paper street", look: "stop-motion animation, ears flapping, the houses slide past behind" },
  { id: "drone", name: "Drone shot", tab: "Animate", film: true, subject: "A winding mountain road after snowfall at sunrise", look: "a drone flies forward above it, one red car drives along the bends, long shadows" },
  { id: "reveal", name: "Product reveal", tab: "Animate", film: true, subject: "A glass perfume bottle on wet black stone", look: "the camera circles slowly, a beam of light sweeps across the glass, water drops run down" },
  { id: "paper-world", name: "Paper world", tab: "Animate", featured: true, film: true, subject: "A reindeer in a paper forest", look: "the camera glides forward between the layers of cut paper, paper snow falls, the reindeer lifts its head" },
  { id: "pour", name: "Slow motion", tab: "Animate", film: true, subject: "Chai poured from high above into a small glass", look: "extreme slow motion, side view, steam and bubbles, warm light, dark background" },
  { id: "follow", name: "Follow shot", tab: "Animate", film: true, subject: "A cyclist on an autumn street", look: "the camera follows from behind at the same speed, leaves lift in the wind, early morning mist" },
  { id: "globe", name: "Tiny world", tab: "Animate", film: true, subject: "A tiny village inside a snow globe", look: "snow swirls around the houses, the windows glow, the camera moves in slowly" },
  { id: "steam", name: "Slow close-up", tab: "Animate", film: true, subject: "A hot cup of tea by a window", look: "the camera moves in slowly, steam curls up through the light, nothing else moves" },
]

export const inTab = (tab: DesignTab) => DESIGNS.filter((d) => (tab === "Featured" ? d.featured : d.tab === tab))
export const pictureOf = (d: Design) => `/art/designs/${d.id}.webp`
export const filmOf = (d: Design) => (d.film ? `/art/designs/${d.id}.mp4` : undefined)

/** The subject the prompt opens with. With images to work from, a new look is given to them instead. */
export const subjectOf = (d: Design, refs: number) => (refs && d.tab === "Restyle" ? "The same image" : d.subject)
export const promptOf = (d: Design, refs = 0) => `${subjectOf(d, refs)}, ${d.look}.`

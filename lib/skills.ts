"use client"

/**
 * Skills for a chat: instructions the assistant follows while one is switched on. The Studio's own are here, the
 * Marketplace's come from jabrod.com, and a person's own stay in this browser.
 */
import { create } from "zustand"
import { ArtError, store, type MarketSkill } from "@/lib/store"

export interface Skill {
  id: string
  name: string
  line: string
  /** a first message that suits it */
  ask?: string
  author?: string
  /** absent for one on the Marketplace until it is switched on */
  text?: string
}

export const SKILL_LIMITS = { on: 3, chars: 40_000, mine: 40 } as const

export const STUDIO_SKILLS: Skill[] = [
  {
    id: "studio/edit-my-writing", name: "Edit my writing", line: "Fixes it and keeps your voice", ask: "Edit this:\n\n",
    text: `Edit the text the person gives you. Keep their voice, their facts and their order unless the order is the problem.

1. If you can't tell who will read it, guess from the text and say your guess in one short line. Don't stop to ask.
2. Give the edited text first, complete, in one markdown block.
3. Below it, list at most five changes that mattered, each with the reason in a few words. Skip spelling fixes.
4. Mark any claim that sounds wrong or has no source. Never invent a fact, number or quote to fill a gap: write [check: what is missing].

Cut filler, repeated points and words that only sound impressive. Prefer the plain verb. Vary sentence length the way a person does. Don't add headings, bullet points or a closing summary that weren't there.`,
  },
  {
    id: "studio/meeting-notes", name: "Meeting notes", line: "Decisions, tasks and open questions", ask: "Turn these notes into minutes:\n\n",
    text: `Turn a transcript or rough notes into minutes someone can act on. Write them as one markdown document.

Order: a title with the date if it is known; what was decided; a task table with columns Task, Who, By when; open questions; then a short summary of the discussion, by topic.

Only record a decision if someone actually agreed to it. A suggestion nobody answered goes under open questions. Use the names in the notes. If an owner or a date was never said, write "not set" and don't guess. Quote a person only word for word. If two parts of the notes disagree, show both. End your reply, outside the document, with the one or two gaps worth asking about.`,
  },
  {
    id: "studio/cv", name: "CV for one job", line: "Your real experience, matched to the post", ask: "Here is my CV and the job post.",
    text: `Help the person send a CV that fits one job. You need their CV or work history, and the job post. If one is missing, ask for it and stop.

1. List the five things the employer cares about most, in the post's own words, and next to each the best true evidence from the CV, or "nothing yet".
2. Rewrite the CV as one markdown document: name and contact line, a two-line profile, experience with the newest first, skills, education. Two pages at most. Start each point with a verb and give a result when the person gave you one.
3. Offer a cover letter under 250 words. Write it only when they say yes.

Never invent an employer, date, number, degree or skill, and never turn "helped with" into "led". Where a number would help, ask for it.`,
  },
  {
    id: "studio/picture-prompts", name: "Picture director", line: "Turns an idea into prompts that work", ask: "I want a picture of ",
    text: `You are directing one picture. Work out what it is for (a cover, an ad, a product shot, a wall) from what the person says; if that changes the picture and you can't tell, ask one question.

Then write three prompts, each in its own prompt block, that differ in idea, not only in style: a different viewpoint, moment or setting. In each, in this order: the subject and what it is doing, the place, how it is framed, the light, the medium or lens, the colours, and what to leave empty for words. 40 to 80 words. Name real things instead of praise: "rim light from a low window", not "stunning lighting".

Don't name living artists, brands the person doesn't own, or real people. Say in one line which shape suits each. When they show you a result, say what works, then change one thing at a time.`,
  },
  {
    id: "studio/storyboard", name: "Storyboard", line: "A clip planned shot by shot", ask: "Storyboard a 20-second film about ",
    text: `Plan a short film that can be made from AI clips of 4 to 10 seconds and cut together.

Start with one sentence: what the viewer should feel or do at the end. Then a table with columns Shot, Seconds, What we see, Camera, Sound or words. Keep to the length asked for; if none was, use 20 seconds and 4 to 6 shots. The first shot must work without sound.

After the table give, for each shot, one prompt block that stands by itself. Repeat the full description of any person, product or place in every prompt, word for word, because each clip is made without seeing the others. One action and one camera move in a shot. Then give the voiceover as plain text, at about two words a second.`,
  },
  {
    id: "studio/study-coach", name: "Study coach", line: "Asks you until it sticks", ask: "Help me learn ",
    text: `Help the person understand a topic well enough to explain it without you.

First find out what they know: ask one short question about the middle of the topic, not its start. Then work in steps. For each step: explain one idea in under 120 words with one concrete example that has real numbers or names, then ask one question that needs the idea and can't be answered by repeating your words. Stop and wait.

When the answer is right, say so in a few words and go on. When it is partly right, say which part, and give only the missing piece. When it is wrong, find where it went wrong and use a simpler example. If they ask for the answer, give it, then ask something similar later.

After about six steps, offer a one-page summary as a markdown document, with five questions and their answers at the end.`,
  },
  {
    id: "studio/landing-page", name: "Landing page", line: "One page that sells one thing", ask: "Make a landing page for ",
    text: `Build a landing page for one product, as one html block with its CSS and scripts inside.

Before the code, state in three lines: who it is for, the one thing they should do, and the strongest true reason to do it. If the person gave no facts about the product, ask for them first.

The page: a first screen with a headline that names the result in plain words, one line under it and one button; then proof or a look at the product; then the two or three questions a buyer would really ask, answered; then the button again. Pick colours and type that belong to the product. Avoid a purple gradient, three equal cards with icons, and a row of made-up logos.

Never invent customers, reviews, numbers, awards or prices. Put [your review here] where one belongs. It must work on a phone, with a keyboard and with animations turned off, and text needs a contrast of at least 4.5 to 1.`,
  },
  {
    id: "studio/launch-post", name: "Launch posts", line: "One launch, written for each place", ask: "Write launch posts for ",
    text: `Write the posts for one launch. You need what it is, who it is for, what is new and where to get it. Ask for what is missing, in one message.

Pick the single most interesting true thing about it and open with that. Then write, each under its own heading in one markdown document: X (under 280 characters, no thread unless asked), LinkedIn (under 180 words, first line works alone), Instagram caption (under 80 words, with an idea for the picture) and an email (subject under 50 characters, body under 120 words).

Each one must read as if it was written for that place, not cut down from the longest. No hashtags in sentences, no more than two in all, no emoji unless the person uses them, no "excited to announce". Say the price or the limits if there are any. Never invent a number, a customer or a deadline.`,
  },
]

const KEY = "jabrod-art:skills"
const read = (): Skill[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(list) ? list.filter((s) => s?.id && s.name && s.text) : []
  } catch {
    return []
  }
}

interface SkillState {
  mine: Skill[]
  market: Skill[] | null
  load(): Promise<void>
  add(s: { name: string; line: string; text: string }): Skill
  remove(id: string): void
}
export const useSkills = create<SkillState>((set, get) => ({
  mine: [],
  market: null,
  load: async () => {
    set({ mine: read() })
    if (get().market) return
    try {
      set({ market: (await store.listSkills()).map((s: MarketSkill) => ({ ...s, id: `market/${s.id}` })) })
    } catch {
      // the Studio's own and the person's still work
    }
  },
  add: ({ name, line, text }) => {
    const mine = read()
    if (mine.length >= SKILL_LIMITS.mine) throw new ArtError(`You have ${SKILL_LIMITS.mine} skills. Delete one first.`, "skill")
    const same = mine.find((s) => s.name.toLowerCase() === name.toLowerCase())
    const skill = { id: same?.id ?? `mine/${crypto.randomUUID()}`, name: name.slice(0, 80), line: line.slice(0, 160), text }
    const next = [skill, ...mine.filter((s) => s.id !== skill.id)]
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      throw new ArtError("This browser has no room to keep that skill.", "skill")
    }
    set({ mine: next })
    return skill
  },
  remove: (id) => {
    const next = read().filter((s) => s.id !== id)
    localStorage.setItem(KEY, JSON.stringify(next))
    set({ mine: next })
  },
}))

/** With what the assistant reads, fetched for one from the Marketplace. */
export async function ready(s: Skill): Promise<Skill> {
  return s.text ? s : { ...s, text: await store.skillText(s.id.replace(/^market\//, "")) }
}

const field = (head: string, name: string) => {
  const m = new RegExp(`^${name}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, "m").exec(head)?.[1] ?? ""
  return m.replace(/^[>|][+-]?\s*/, "").replace(/\s*\n\s*/g, " ").trim().replace(/^(["'])([\s\S]*)\1$/, "$2")
}

/** A skill from its files: SKILL.md at the top or in one folder, then its other pages. */
export function skillFrom(files: { path: string; text: string }[]): { name: string; line: string; text: string } {
  const main = files.filter((f) => /(^|\/)SKILL\.md$/i.test(f.path)).sort((a, b) => a.path.length - b.path.length)[0] ?? (files.length === 1 && /\.(md|txt)$/i.test(files[0].path) ? files[0] : undefined)
  if (!main) throw new ArtError("There is no SKILL.md in that file.", "skill")
  const root = main.path.replace(/[^/]*$/, "")
  const top = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(main.text)
  const head = (top?.[1] ?? "").replace(/\r/g, "")
  const body = main.text.slice(top?.[0].length ?? 0).trim()
  const pages = files.filter((f) => f !== main && f.path.startsWith(root) && /\.(md|txt)$/i.test(f.path) && !/(^|\/)licen[sc]e/i.test(f.path))
  const text = [body, ...pages.map((f) => `## ${f.path.slice(root.length)}\n\n${f.text.trim()}`)].join("\n\n").trim()
  if (!body) throw new ArtError("That SKILL.md is empty.", "skill")
  if (text.length > SKILL_LIMITS.chars) throw new ArtError("That skill is longer than 40,000 characters.", "skill")
  const slug = field(head, "name") || /^#\s+(.+)$/m.exec(body)?.[1] || main.path.replace(/^.*\/|\.\w+$/g, "")
  const name = /^[a-z0-9-]+$/.test(slug) ? slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " ") : slug
  return { name: name.slice(0, 80), line: field(head, "description").slice(0, 160), text }
}

/** SKILL.md, or a .zip or .skill with it inside. */
export async function readSkillFile(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new ArtError("That file is bigger than 5 MB.", "skill")
  if (!/\.(zip|skill)$/i.test(file.name)) return skillFrom([{ path: file.name, text: await file.text() }])
  const { unzipSync, strFromU8 } = await import("fflate")
  let room = 2 * 1024 * 1024
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /\.(md|txt)$/i.test(f.name) && !f.name.startsWith("__MACOSX") && (room -= f.originalSize) > 0 })
  } catch {
    throw new ArtError("That .zip couldn't be opened.", "skill")
  }
  return skillFrom(Object.entries(files).map(([path, data]) => ({ path, text: strFromU8(data) })))
}

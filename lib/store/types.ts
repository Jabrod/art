import type { AssetRef, BoardDoc, MediaKind } from "@/lib/board"
import type { Copies } from "@/lib/picture-sources"

/** A failure the studio shows to the person as it is (message is written for them). */
export class ArtError extends Error {
  constructor(
    message: string,
    public code = "error",
    public status = 0,
  ) {
    super(message)
  }
}

export interface Me {
  signedIn: boolean
  user?: { name: string; email: string }
  /** Credits this month. */
  /** plan: "Free", "Plus" or "Pro"; video: this account can make video now (lib/maker.ts videoLocked, isPaid) */
  credits?: { used: number; limit: number; left: number; pro: boolean; plan?: string; video?: boolean }
  /** Whether this person has JBD signed in on a computer (Open JBD vs Download JBD). */
  jbd?: { hasDevice: boolean }
  /** Where to send a signed-out person (returns to the studio afterwards). */
  signInUrl?: string
}

export interface BoardSummary {
  id: string
  title: string
  updatedAt: string
  thumbnailUrl?: string | null
}

export interface Board {
  id: string
  title: string
  doc: BoardDoc
  updatedAt: string
}

export type SaveResult = { updatedAt: string } | { conflict: true }

export interface ImageModel {
  id: string
  label: string
  vendor: string
  /** for one image at its usual quality */
  credits: number
  aspects: string[]
  default?: boolean
  quality?: string
  qualities?: { id: string; credits: number }[]
  /** how many images it can work from, and what each adds */
  refs?: number
  refCredits?: number
}

export interface VideoModel {
  id: string
  label: string
  vendor: string
  durations: number[]
  resolutions: string[]
  aspects: string[]
  audio: boolean
  /** credits for one second, by resolution, silent and with audio */
  creditsPerSecond: Record<string, number>
  audioCreditsPerSecond: Record<string, number>
  default?: boolean
  /** 1 = it can start from an image; 2 = and end on one */
  frames?: 1 | 2
}

export interface VoiceModel {
  /** not in the API yet */
  vendor?: string
  id: string
  label: string
  voices: string[]
  /** credits for 1,000 characters */
  creditsPer1k: number
  default?: boolean
}

export interface ChatModel {
  id: string
  label: string
  vendor: string
  tier: "fast" | "smart"
  default?: boolean
  /** Effort levels this model takes, lowest first. Absent = it has none, and no control shows. */
  efforts?: string[]
  /** The level it uses when none is picked. Absent = not known, so none is shown as picked. */
  effort?: string
  /**
   * Whether it thinks before it answers. "always" = it does and that can't be switched off (effort
   * sets how much); "on" / "off" = it can be switched, and this is how it starts. Absent = it doesn't.
   */
  thinking?: "always" | "on" | "off"
  /** It can look at pictures. Absent = not known, so it is tried. */
  vision?: boolean
}

/** Sent with a chat message, only when the model's entry above says it takes them. */
export interface ChatOptions {
  effort?: string
  thinking?: boolean
}

/** What a chat message can carry besides words. The studio shows a control only for what the API says it takes. */
export type ChatFeature = "files" | "skills" | "search" | "edit" | "tools" | "apps" | "transcribe" | "browser" | "computer" | "memory" | "library" | /** it changes, converts and makes media itself, and starts sessions */ "agent" | /** designs go to Canva and come back */ "canva"

/** The text of a document, or a picture from the Library. `original`: where the file itself is, as it was attached. */
export type ChatFile = { kind: "text"; name: string; text?: string; /** only the first part of it */ cut?: boolean; original?: string } | { kind: "image"; name: string; assetId?: string; url?: string; original?: string }

export interface MessageExtras extends ChatOptions {
  files?: ChatFile[]
  skills?: { name: string; text: string }[]
  search?: boolean
  /** ids of the connected apps it may use */
  apps?: string[]
  /** those of them that may change things without asking */
  goAhead?: string[]
  /** An earlier message of the person's that this one takes the place of, with all that followed. Files and skills left out stay as they were. */
  replace?: string
  /** ids of what was made on the page itself in this chat, oldest first */
  media?: string[]
  /** Carry on with the last reply: no message of the person's goes with it. */
  go?: boolean
}

/** A clip that was still being made when the reply went on without it. */
export interface ComingClip {
  id: string
  job: string
  prompt: string
  aspect?: string
  error?: string
}

/** Something the assistant did on its way to a reply. */
export interface Step {
  id: string
  tool: "search" | "read" | "image" | "app" | "run" | "file" | "get" | "remember" | "forget" | "chats" | "change" | "clip" | "voice" | "find" | "session"
  /** what it is about: the search, the page, the app's action */
  text: string
  url?: string
  state: "run" | "done" | "failed"
  /** its result in a few words */
  detail?: string
  /** what was typed in the terminal, or written to a file, and what came back */
  command?: string
  out?: string
  /** lines of a file that are new, and that are gone */
  added?: number
  removed?: number
  /** how much of the reply was written when it began */
  at?: number
  /** a design in the person's Canva. `draft`: it has changes that aren't saved yet. No id: it is being made */
  design?: { id?: string; draft?: string }
  /** a session: what it did, and the chat it is kept in */
  steps?: Step[]
  chat?: string
}

/** An app that runs on the assistant's computer. */
export interface AppRun {
  id: string
  name: string
  url: string
  /** it stops then */
  until: string
}

/** A finished file from the assistant's computer. */
export interface MadeFile {
  id: string
  name: string
  url: string
  mime: string
  size: number
}

/** What the studio remembers about the person, for every chat. */
export interface Memory {
  active: boolean
  /** in their own words */
  about: string
  /** newest first */
  notes: { id: string; text: string; at: string }[]
}

export interface PlanPart {
  title: string
  status: "pending" | "in_progress" | "done" | "skipped"
}

/** Why a reply stopped before it was finished. */
export type EndedBy = "steps" | "time" | "credits" | "length"

/** Something it wants to change in a connected app. Nothing happens until the person allows it. */
export interface Ask {
  id: string
  app: string
  tool: string
  args: Record<string, unknown>
  state: "waiting" | "done" | "failed" | "no"
  result?: string
}

/** What arrives between the words of a reply. */
export type ChatEvent = { step: Step } | { ask: Ask } | { asset: LibraryAsset } | { clip: ComingClip } | { made: MadeFile } | { app: AppRun } | { plan: PlanPart[] } | { end: EndedBy }

export interface ConnectedApp {
  id: string
  name: string
  url: string
  /** how many things it can look up, and how many it can change */
  reads: number
  /** things it makes without asking first: new designs in Canva */
  makes?: number
  writes: number
  /** its sign-in has run out */
  signIn?: boolean
}
export interface AppOffer {
  name: string
  url: string
  line: string
}

/** A skill on Jabrod's Marketplace that works in a chat. */
export interface MarketSkill {
  /** author/name */
  id: string
  name: string
  line: string
  ask?: string
  author: string
}

export interface Models {
  features?: ChatFeature[]
  chat: ChatModel[]
  image: ImageModel[]
  video: VideoModel[]
  voice: VoiceModel[]
  /** credits for each edit. Absent = this server has none. */
  tools?: Record<Exclude<EditTool, "mark">, number> & { mark?: number }
}

export type EditTool = "fill" | "erase" | "cutout" | "expand" | "upscale" | "mark"
export interface EditRequest {
  tool: EditTool
  image: string
  prompt?: string
  /** PNG as base64, white where it may change; for mark, a copy with the marks on it */
  mask?: string
  /** how much to add on each side, as a part of the width or height */
  sides?: { top: number; right: number; bottom: number; left: number }
  /** the exact size it comes out at */
  size?: { width: number; height: number }
}

export interface ImageRequest {
  boardId?: string | null
  prompt: string
  model: string
  /** left out = the shape of the image it works from */
  aspect?: string
  count?: number
  quality?: string
  /** ids of the images to work from */
  from?: string[]
}
export interface SpeechRequest {
  boardId?: string | null
  text: string
  model: string
  voice?: string
}
export interface VideoRequest {
  boardId?: string | null
  prompt: string
  model: string
  seconds: number
  /** left out when it starts on an image, which it takes its shape from */
  aspect?: string
  resolution: string
  audio: boolean
  /** ids of the images it starts and ends on */
  start?: string
  end?: string
}

export type Credits = { used: number; limit: number; left: number }

export type VideoStatus = { status: "pending" } | { status: "done"; asset: AssetRef } | { status: "error"; error: string }

/** A file in the Library (everything uploaded or generated). */
export interface LibraryAsset extends AssetRef, Copies {
  source: "upload" | "generated"
  prompt?: string
  model?: string
  boardId?: string
  createdAt: string
  /** the image it was made from, and the edit */
  from?: string
  tool?: string
  favourite?: boolean
  folder?: string
  /** in the bin since then */
  deletedAt?: string
}

export interface AssetFilter {
  q?: string
  folder?: string
  favourite?: boolean
  uploads?: boolean
  oldest?: boolean
  bin?: boolean
}
export interface AssetChange {
  name?: string
  favourite?: boolean
  /** null takes them out of their folder */
  folder?: string | null
  deleted?: boolean
}
export interface Folder {
  name: string
  files: number
  cover?: string
}

export interface Chat {
  id: string
  title: string
  model: string
  boardId: string | null
  updatedAt: string
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  files?: ChatFile[]
  /** names of the skills it was sent with */
  skills?: string[]
  search?: boolean
  steps?: Step[]
  asks?: Ask[]
  plan?: PlanPart[]
  end?: EndedBy
  assets?: LibraryAsset[]
  clips?: ComingClip[]
  made?: MadeFile[]
  app?: AppRun
  /** the server's id, for a message sent while this chat was open */
  saved?: string
  model?: string | null
  createdAt: string
}

export interface UploadInfo {
  kind: MediaKind
  width?: number
  height?: number
  durationMs?: number
}

/**
 * Everything the studio needs from a backend. `remote` is jabrod.com (art.jabrod.com/api/art);
 * `local` keeps boards in this browser for running the studio with no account.
 */
export interface BoardStore {
  mode: "remote" | "local"
  me(): Promise<Me>
  models(): Promise<Models>
  listBoards(): Promise<BoardSummary[]>
  createBoard(title: string): Promise<Board>
  getBoard(id: string): Promise<Board>
  saveBoard(id: string, change: { title?: string; doc?: BoardDoc; thumbnail?: string | null }, updatedAt: string): Promise<SaveResult>
  deleteBoard(id: string): Promise<void>
  upload(file: File, boardId: string | null, info: UploadInfo, onProgress?: (fraction: number) => void): Promise<AssetRef>
  /** Keeps a file as it is with a chat message, not in the Library. Gives its address. */
  attach?(file: File): Promise<string>
  /** A URL the browser can play or show (remote URLs as they are; local blobs as object URLs). */
  resolveUrl(asset: AssetRef): Promise<string>
  generateImage(req: ImageRequest): Promise<{ assets: AssetRef[]; credits: Credits }>
  generateSpeech(req: SpeechRequest): Promise<{ asset: AssetRef; credits: Credits }>
  startVideo(req: VideoRequest): Promise<{ job: string; credits: Credits }>
  videoStatus(job: string, boardId: string | null, prompt?: string): Promise<VideoStatus>
  listAssets(kind?: MediaKind, before?: string, filter?: AssetFilter): Promise<LibraryAsset[]>
  changeAssets(ids: string[], change: AssetChange): Promise<LibraryAsset[]>
  /** For good. Only files in the bin. */
  removeAssets(ids: string[]): Promise<string[]>
  /** A clip's first frame, to show for it. Kept once. */
  keepPoster(id: string, picture: Blob): Promise<void>
  listFolders(): Promise<Folder[]>
  /** Copies an image or a clip from the web into the Library. */
  importLink(url: string): Promise<LibraryAsset>
  editImage(req: EditRequest): Promise<{ asset: LibraryAsset; credits: Credits }>
  improvePrompt(text: string, kind: "image" | "video"): Promise<{ prompt: string; credits: Credits }>
  listChats(opts?: { q?: string; boardId?: string }): Promise<Chat[]>
  createChat(opts: { model?: string; boardId?: string | null; title?: string }): Promise<Chat>
  getChat(id: string): Promise<{ chat: Chat; messages: ChatMessage[] }>
  updateChat(id: string, change: { title?: string; model?: string }): Promise<Chat>
  deleteChat(id: string): Promise<void>
  /** What is said in a piece of sound (WAV, one channel, 16 kHz, up to 4 MB), with times in seconds. */
  transcribe(wav: Blob): Promise<{ text: string; segments: { text: string; start: number; end: number }[] }>
  /** A web page for the browser beside the chat, with its scripts taken out. */
  openPage(url: string): Promise<{ url: string; title: string; html: string; /** what its links start from, when it says so itself */ base?: string }>
  listSkills(): Promise<MarketSkill[]>
  skillText(id: string): Promise<string>
  /** Sends a message and streams the reply into onDelta. Resolves with the chat's title, and with the reply itself when the stream stalled and it came from the saved chat. */
  sendMessage(chatId: string, content: string, model: string, onDelta: (text: string) => void, signal?: AbortSignal, options?: MessageExtras, on?: { saved?: (id: string) => void; event?: (e: ChatEvent) => void }): Promise<{ title: string; reply?: ChatMessage }>
  /** Answers what the assistant asked to do in an app. */
  answerAsk(chatId: string, askId: string, allow: boolean): Promise<Ask>
  /** How a design in the person's Canva looks now. `image` is a data: address. */
  designNow(id: string, draft?: string, page?: number): Promise<{ image: string; title?: string; pages?: number }>
  /** Starts an app of the assistant's again. */
  startApp(chatId: string, app: string): Promise<AppRun>
  listApps(): Promise<{ apps: ConnectedApp[]; offers: AppOffer[] }>
  /** Connects an app, or gives the address where the person signs in to it. */
  connectApp(app: { name?: string; url: string; key?: string; back: string }): Promise<{ app?: ConnectedApp; signIn?: string }>
  disconnectApp(id: string): Promise<void>
  memory(): Promise<Memory>
  changeMemory(change: { active?: boolean; about?: string; forget?: string[] | "all" }): Promise<Memory>
}

"use client"

/**
 * The composer: what to make on top, the words, then the model and its options.
 * The chat, the Image, Video and Voice pages and a board's assistant all use it. Models and options come from
 * the API's model list (lib/maker.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowUp, Bot, Clock, Gem, Layers, Loader2, Lock, Mic, Monitor, RectangleHorizontal, Send, Square, Undo2, Volume2, VolumeX, WandSparkles } from "lucide-react"
import { creditLabel, useApp } from "@/lib/app-state"
import { KIND, STUDIO_KINDS, type StudioKind } from "@/lib/kinds"
import { costOf, pickChat, pickImage, pickVideo, pickVoice, SAME, useMaker, videoLocked, videoModelChange } from "@/lib/maker"
import { addFiles, idsOf, useMaterials } from "@/lib/materials"
import type { MakeRequest } from "@/lib/making"
import { useSkills, STUDIO_SKILLS, type Skill } from "@/lib/skills"
import { store, type ChatOptions, type Models } from "@/lib/store"
import { placed, placeOf, placesFor } from "@/lib/places"
import { complain } from "@/lib/working"
import { AddRefs, Frames, Refs } from "@/components/studio/Materials"
import { Typed } from "./Typed"
import { OnMessage, PlusMenu, SkillSuggest, type Extras } from "./Attach"
import { ModelPicker } from "@/components/ui/ModelPicker"
import { Segmented } from "@/components/ui/Segmented"
import { Select } from "@/components/ui/Select"

const shapeOf = (a?: { width?: number; height?: number }) => (a?.width && a.height ? `${a.width}:${a.height}` : "1:1")

/** The request the composer's current settings make, with the model's name for showing. Null while an image is still uploading. */
export function buildRequest(kind: Exclude<StudioKind, "chat">, models: Models | null, text: string, boardId?: string | null): { request: MakeRequest; model: string; aspect?: string } | null {
  const s = useMaker.getState().s
  if (kind === "image") {
    const { refs } = useMaterials.getState()
    const p = pickImage(models, s, refs.length)
    const from = p && idsOf(refs.slice(0, p.from))
    if (!p || !from) return null
    const aspect = p.aspect !== SAME ? p.aspect : shapeOf(refs[0]?.asset)
    return { request: { kind, req: { boardId, prompt: placed(text, placeOf("image", s.place)), model: p.model.id, aspect: p.aspect === SAME ? undefined : p.aspect, count: p.count, quality: p.quality, ...(from.length && { from }) } }, model: p.model.label, aspect }
  }
  if (kind === "video") {
    const p = pickVideo(models, s, useApp.getState().me?.credits?.left)
    const { start, end } = useMaterials.getState()
    const frames = p && idsOf([...start, ...(start.length ? end : [])].slice(0, p.model.frames ?? 0))
    if (!p || !frames) return null
    return { request: { kind, req: { boardId, prompt: text, model: p.model.id, seconds: p.seconds, aspect: frames[0] ? undefined : p.aspect, resolution: p.resolution, audio: p.sound, ...(frames[0] && { start: frames[0] }), ...(frames[1] && { end: frames[1] }) } }, model: p.model.label, aspect: frames[0] ? shapeOf(start[0].asset) : p.aspect }
  }
  const p = pickVoice(models, s)
  return p ? { request: { kind, req: { boardId, text, model: p.model.id, voice: p.voice } }, model: p.model.label } : null
}

/** Where it is going, which sets its shape. */
function PlacePick({ kind, value, onChange }: { kind: "image" | "video"; value: string; onChange: (id: string) => void }) {
  return <Select label="For" value={placeOf(kind, value) ? value : ""} onChange={onChange} icon={<Send className="size-3.5" />} options={[{ value: "", label: "For anywhere" }, ...placesFor(kind).map(([id, p]) => ({ value: id, label: p.label }))]} />
}

const TABS = STUDIO_KINDS.map((k) => ({ value: k, label: KIND[k].label, icon: KIND[k].icon }))

interface Props {
  kind: StudioKind
  /** given = the other kinds show as tabs */
  onKind?: (k: StudioKind) => void
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  busy?: boolean
  /** a reply is streaming: the button stops it */
  onStop?: () => void
  chatModel?: string
  onChatModel?: (id: string) => void
  compact?: boolean
  rows?: number
  /** what a chat message can carry besides words */
  extras?: Extras
  /** types out things to ask for while it is empty */
  ideas?: boolean
  inputRef: React.RefObject<HTMLTextAreaElement | null>
}

export function Composer({ kind, onKind, value, onChange, onSubmit, busy, onStop, chatModel, onChatModel, compact, rows = 3, extras, ideas, inputRef }: Props) {
  const models = useApp((s) => s.models)
  const credits = useApp((s) => s.me?.credits)
  const openPlans = useApp((s) => s.openPlans)
  const { s, set } = useMaker()
  const refs = useMaterials((m) => m.refs)
  const startsOn = useMaterials((m) => m.start.length > 0)
  const waiting = useMaterials((m) => (kind === "image" ? m.refs : kind === "video" ? [...m.start, ...m.end] : []).some((p) => !p.asset))
  const image = pickImage(models, s, refs.length)
  const video = pickVideo(models, s, credits?.left)
  const voice = pickVoice(models, s)
  const chat = models?.chat.find((m) => m.id === chatModel)
  const options = pickChat(chat, s)
  const setOption = (change: ChatOptions) => chat && set({ chat: { ...s.chat, [chat.id]: { ...s.chat[chat.id], ...change } } })
  const locked = kind === "video" && videoLocked(credits)
  // the assistant decides what it takes, so there is no price to show first
  const assisted = (kind === "image" || kind === "video") && s.assistant && Boolean(models?.features?.includes("agent"))
  const cost = assisted ? undefined : costOf(kind, models, s, value.trim(), credits?.left, refs.length)
  const ready = kind === "chat" ? Boolean(chat) : kind === "image" ? Boolean(image) : kind === "video" ? Boolean(video) : Boolean(voice)
  const max = kind === "video" ? 2000 : kind === "chat" ? 40_000 : 4000

  const more = kind === "chat" ? extras : undefined
  const reading = more?.attached.some((a) => !a.files) || more?.skills.some((k) => !k.text)
  const about = more?.attached.some((a) => a.about)
  const filled = Boolean(value.trim() || more?.attached.some((a) => !a.about)) && !reading && !waiting

  // "/" at the start picks a skill
  const slash = more?.features.includes("skills") ? /^\/([^\s/]*)$/.exec(value)?.[1].toLowerCase() : undefined
  const { mine, market, load } = useSkills()
  const [at, setAt] = useState(0)
  const [shut, setShut] = useState(false)
  const slashing = slash !== undefined
  useEffect(() => {
    if (slashing) load()
    setShut(false)
  }, [slashing, load])
  useEffect(() => setAt(0), [slash])
  const found = useMemo(() => (slash === undefined ? [] : [...mine, ...STUDIO_SKILLS, ...(market ?? [])].filter((k) => k.name.toLowerCase().replace(/ /g, "").includes(slash) || k.name.toLowerCase().includes(slash)).slice(0, 6)), [slash, mine, market])
  const suggest = slashing && !shut
  const pickSkill = (k: Skill) => {
    onChange("")
    if (!more?.skills.some((x) => x.id === k.id)) more?.onSkill(k)
    inputRef.current?.focus()
  }

  const typing = Boolean(ideas) && !value && !more?.attached.length
  const idea = useRef("")
  const takeIdea = (text: string) => {
    onChange(text)
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(text.length, text.length)
    })
  }

  const onImage = startsOn && Boolean(video?.model.frames)
  // images go in by the button, a paste or a drop
  const slot = kind === "image" && models?.image.some((m) => m.refs) ? "refs" : kind === "video" && models?.video.some((m) => m.frames) ? "start" : null
  const [over, setOver] = useState(false)

  const [improving, setImproving] = useState(false)
  const [first, setFirst] = useState<{ from: string; to: string } | null>(null)
  const improved = first?.to === value ? first : null
  const improve = async () => {
    if (kind !== "image" && kind !== "video") return
    if (improved) return onChange(improved.from)
    setImproving(true)
    try {
      const r = await store.improvePrompt(value.trim(), kind)
      setFirst({ from: value, to: r.prompt })
      onChange(r.prompt)
      useApp.getState().setCredits(r.credits)
    } catch (e) {
      complain(e)
    } finally {
      setImproving(false)
    }
  }

  // grow with the text, where the browser can't do it by itself (field-sizing)
  useEffect(() => {
    const t = inputRef.current
    if (!t || CSS.supports("field-sizing", "content")) return
    t.style.height = "auto"
    t.style.height = `${Math.min(t.scrollHeight, 260)}px`
  }, [value, kind, inputRef])

  return (
    <div data-kind={kind} className={`w-full ${compact ? "relative" : "vt-composer relative z-[3]"}`}>
      {suggest && more && (
        <SkillSuggest
          list={found}
          at={at}
          onPick={pickSkill}
          onAll={() => {
            onChange("")
            more.onSkills()
          }}
        />
      )}
      <div
        data-snow="ledge"
        className={`composer rounded-[28px] bg-black ${compact ? "p-2" : "p-2.5"} ${over ? "outline-2 outline-dashed outline-blue" : ""}`}
        onDragOver={(e) => {
          if (!slot || !e.dataTransfer.types.includes("Files")) return
          e.preventDefault()
          e.stopPropagation()
          setOver(true)
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
        onDrop={(e) => {
          setOver(false)
          if (!slot || !e.dataTransfer.files.length) return
          e.preventDefault()
          e.stopPropagation()
          void addFiles(slot, [...e.dataTransfer.files])
        }}
      >
        {onKind && (
          <Segmented
            label="Make"
            small={compact || rows === 1}
            bare
            value={kind}
            onChange={(k) => {
              onKind(k)
              inputRef.current?.focus()
            }}
            items={TABS}
            className={compact ? "" : "-ml-0.5 mb-1"}
          />
        )}
        {more && <OnMessage {...more} />}
        {kind === "image" && slot && image && <Refs takes={image.from} model={image.model.label} />}
        {kind === "video" && slot && video && <Frames takes={video.model.frames ?? 0} model={video.model.label} />}
        <div className="relative">
        <textarea
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files]
            if (slot && files.length && !e.clipboardData.types.includes("text/plain")) {
              e.preventDefault()
              return void addFiles(slot, files)
            }
            // copied cells and slides bring a picture of themselves along with their text
            if (!files.length || !extras?.features.includes("files") || e.clipboardData.types.includes("text/plain")) return
            e.preventDefault()
            extras.onAttach(files)
          }}
          aria-controls={suggest ? "skill-suggest" : undefined}
          aria-activedescendant={suggest && found[at] ? `skill-${at}` : undefined}
          onKeyDown={(e) => {
            if (typing && e.key === "ArrowRight" && idea.current) {
              e.preventDefault()
              return takeIdea(idea.current)
            }
            if (suggest) {
              if (e.key === "Escape") {
                e.stopPropagation()
                return setShut(true)
              }
              if (found.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault()
                return setAt((i) => (i + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length)
              }
              if (found[at] && (e.key === "Enter" || e.key === "Tab") && !e.nativeEvent.isComposing) {
                e.preventDefault()
                return pickSkill(found[at])
              }
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (filled && ready && !busy && !locked && !onStop) onSubmit()
            }
          }}
          rows={compact ? 2 : rows}
          maxLength={max}
          placeholder={typing ? "" : about ? "Describe edits" : KIND[kind].placeholder}
          aria-label={about ? "Describe edits" : KIND[kind].placeholder}
          style={{ minHeight: `${(compact ? 2 : rows) * (compact ? 24 : 28) + 6}px` }}
          className={`block max-h-[260px] w-full resize-none bg-transparent px-3 pt-1.5 text-ink [field-sizing:content] placeholder:text-[var(--faint)] scroll-thin ${compact ? "text-[15px] leading-6" : "text-[18px] leading-7 tracking-[-0.01em]"}`}
        />
        {typing && <Typed key={kind} kind={kind} current={idea} />}
        </div>
        <div className="mt-2 flex items-end gap-2">
          <div key={kind} className="fade flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {more && <PlusMenu {...more} />}
            {kind === "chat" && chat && <ModelPicker kind="chat" models={models} value={chat.id} onChange={(id) => onChatModel?.(id)} chat={chat} options={options} onOptions={setOption} />}
            {kind === "image" && image && (
              <>
                {slot && <AddRefs />}
                <PlacePick kind="image" value={s.place} onChange={(place) => set({ place })} />
                <ModelPicker kind="image" models={models} value={image.model.id} onChange={(imageModel) => set({ imageModel })} />
                {!placeOf("image", s.place) && <Select label="Shape" value={image.aspect} onChange={(imageAspect) => set({ imageAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={[...(image.from ? [{ value: SAME, label: "Same" }] : []), ...image.model.aspects.map((v) => ({ value: v, label: v }))]} />}
                {(image.model.qualities?.length ?? 0) > 1 && <Select label="Quality" value={image.quality ?? ""} onChange={(quality) => set({ quality })} icon={<Gem className="size-3.5" />} options={image.model.qualities!.map((v) => ({ value: v.id, label: v.id }))} />}
                <Select label="How many" value={String(image.count)} onChange={(v) => set({ count: Number(v) })} icon={<Layers className="size-3.5" />} options={["1", "2", "3", "4"].map((v) => ({ value: v, label: v }))} />
              </>
            )}
            {kind === "video" && video && (
              <>
                <ModelPicker kind="video" models={models} value={video.model.id} onChange={(id) => set(videoModelChange(models, s, id, credits?.left))} />
                <Select label="Length" value={String(video.seconds)} onChange={(v) => set({ seconds: Number(v) })} icon={<Clock className="size-3.5" />} options={video.model.durations.map((d) => ({ value: String(d), label: `${d}s` }))} />
                {!onImage && <PlacePick kind="video" value={s.place} onChange={(place) => set({ place })} />}
                {!onImage && !placeOf("video", s.place) && <Select label="Shape" value={video.aspect} onChange={(videoAspect) => set({ videoAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={video.model.aspects.map((v) => ({ value: v, label: v }))} />}
                <Select label="Resolution" value={video.resolution} onChange={(resolution) => set({ resolution })} icon={<Monitor className="size-3.5" />} options={video.resolutions.map((v) => ({ value: v, label: v }))} />
                {video.model.audio && (
                  <button type="button" className={`chip ${video.sound ? "chip-active" : ""}`} onClick={() => set({ sound: !video.sound })} aria-pressed={video.sound}>
                    {video.sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />} Sound
                  </button>
                )}
              </>
            )}
            {(kind === "image" || kind === "video") && models?.features?.includes("agent") && (
              <button type="button" className={`chip ${s.assistant ? "chip-active" : ""}`} aria-pressed={s.assistant} title="Made by the assistant, with web search, its computer and your files" onClick={() => set({ assistant: !s.assistant })}>
                <Bot className="size-3.5" /> Assistant
              </button>
            )}
            {(kind === "image" || kind === "video") && models?.tools && value.trim().length > 2 && (
              <button type="button" className="chip pop" onClick={improve} disabled={improving} title={improved ? "Back to your words" : "Write this out as a fuller prompt"}>
                {improving ? <Loader2 className="size-3.5 animate-spin" /> : improved ? <Undo2 className="size-3.5" /> : <WandSparkles className="size-3.5" />} {improved ? "Undo" : "Improve"}
              </button>
            )}
            {kind === "audio" && voice && (
              <>
                <ModelPicker kind="audio" models={models} value={voice.model.id} onChange={(voiceModel) => set({ voiceModel })} />
                {voice.voice && <Select label="Voice" value={voice.voice} onChange={(v) => set({ voice: v })} icon={<Mic className="size-3.5" />} options={voice.model.voices.map((v) => ({ value: v, label: v }))} />}
              </>
            )}
          </div>
          {locked ? (
            <button type="button" onClick={() => openPlans()} className="btn-primary !h-11 shrink-0">
              <Lock className="size-4" /> See plans
            </button>
          ) : (
            <>
              {cost !== undefined && (
                <span aria-hidden className={`shrink-0 self-center text-[13px] text-[var(--muted)] transition-opacity max-sm:hidden ${value.trim() ? "" : "opacity-0"}`}>
                  {creditLabel(cost)}
                </span>
              )}
              <button
                type="button"
                onClick={onStop ?? onSubmit}
                disabled={!onStop && (!filled || !ready || busy)}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-act text-on transition-[background-color,color,transform] duration-200 enabled:hover:bg-act-hi enabled:active:scale-90 disabled:cursor-not-allowed disabled:bg-act/20 disabled:text-act"
                aria-label={onStop ? "Stop" : kind === "chat" ? "Send" : `Make it${cost !== undefined ? `, ${creditLabel(cost)}` : ""}`}
                title={onStop ? "Stop" : kind === "chat" ? "Send" : `Make it${cost !== undefined ? ` (${creditLabel(cost)})` : ""}`}
              >
                <span key={onStop ? "stop" : busy ? "busy" : "send"} className="pop">
                  {onStop ? <Square className="size-4 fill-current" /> : busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" />}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

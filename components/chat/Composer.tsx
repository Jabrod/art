"use client"

/**
 * The composer: what to make on top, the words, then the model and its options.
 * The chat, the Image, Video and Voice pages and a board's assistant all use it. Models and options come from
 * the API's model list (lib/maker.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowUp, Clock, Layers, Loader2, Lock, Mic, Monitor, RectangleHorizontal, Square, Volume2, VolumeX } from "lucide-react"
import { creditLabel, useApp } from "@/lib/app-state"
import { KIND, STUDIO_KINDS, type StudioKind } from "@/lib/kinds"
import { costOf, pickChat, pickImage, pickVideo, pickVoice, useMaker, videoLocked, videoModelChange } from "@/lib/maker"
import type { MakeRequest } from "@/lib/making"
import { useSkills, STUDIO_SKILLS, type Skill } from "@/lib/skills"
import type { ChatOptions, Models } from "@/lib/store"
import { Typed } from "./Typed"
import { OnMessage, PlusMenu, SkillSuggest, type Extras } from "./Attach"
import { ModelPicker } from "@/components/ui/ModelPicker"
import { Segmented } from "@/components/ui/Segmented"
import { Select } from "@/components/ui/Select"

/** The request the composer's current settings make, with the model's name for showing. */
export function buildRequest(kind: Exclude<StudioKind, "chat">, models: Models | null, text: string, boardId?: string | null): { request: MakeRequest; model: string; aspect?: string } | null {
  const s = useMaker.getState().s
  if (kind === "image") {
    const p = pickImage(models, s)
    return p ? { request: { kind, req: { boardId, prompt: text, model: p.model.id, aspect: p.aspect, count: p.count } }, model: p.model.label, aspect: p.aspect } : null
  }
  if (kind === "video") {
    const p = pickVideo(models, s, useApp.getState().me?.credits?.left)
    return p ? { request: { kind, req: { boardId, prompt: text, model: p.model.id, seconds: p.seconds, aspect: p.aspect, resolution: p.resolution, audio: p.sound } }, model: p.model.label, aspect: p.aspect } : null
  }
  const p = pickVoice(models, s)
  return p ? { request: { kind, req: { boardId, text, model: p.model.id, voice: p.voice } }, model: p.model.label } : null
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
  const image = pickImage(models, s)
  const video = pickVideo(models, s, credits?.left)
  const voice = pickVoice(models, s)
  const chat = models?.chat.find((m) => m.id === chatModel)
  const options = pickChat(chat, s)
  const setOption = (change: ChatOptions) => chat && set({ chat: { ...s.chat, [chat.id]: { ...s.chat[chat.id], ...change } } })
  const locked = kind === "video" && videoLocked(credits)
  const cost = costOf(kind, models, s, value.trim(), credits?.left)
  const ready = kind === "chat" ? Boolean(chat) : kind === "image" ? Boolean(image) : kind === "video" ? Boolean(video) : Boolean(voice)
  const max = kind === "video" ? 2000 : kind === "chat" ? 40_000 : 4000

  const more = kind === "chat" ? extras : undefined
  const reading = more?.attached.some((a) => !a.files) || more?.skills.some((k) => !k.text)
  const filled = Boolean(value.trim() || more?.attached.length) && !reading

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
      <div data-snow="ledge" className={`composer rounded-[28px] bg-black ${compact ? "p-2" : "p-2.5"}`}>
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
        <div className="relative">
        <textarea
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files]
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
          placeholder={typing ? "" : KIND[kind].placeholder}
          aria-label={KIND[kind].placeholder}
          style={{ minHeight: `${(compact ? 2 : rows) * (compact ? 24 : 28) + 6}px` }}
          className={`block max-h-[260px] w-full resize-none bg-transparent px-3 pt-1.5 text-ink [field-sizing:content] placeholder:text-[var(--faint)] scroll-thin ${compact ? "text-[15px] leading-6" : "text-[18px] leading-7 tracking-[-0.01em]"}`}
        />
        {typing && <Typed key={kind} kind={kind} current={idea} onPick={takeIdea} />}
        </div>
        <div className="mt-2 flex items-end gap-2">
          <div key={kind} className="fade flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {more && <PlusMenu {...more} />}
            {kind === "chat" && chat && <ModelPicker kind="chat" models={models} value={chat.id} onChange={(id) => onChatModel?.(id)} chat={chat} options={options} onOptions={setOption} />}
            {kind === "image" && image && (
              <>
                <ModelPicker kind="image" models={models} value={image.model.id} onChange={(imageModel) => set({ imageModel })} />
                <Select label="Shape" value={image.aspect} onChange={(imageAspect) => set({ imageAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={image.model.aspects.map((v) => ({ value: v, label: v }))} />
                <Select label="How many" value={String(image.count)} onChange={(v) => set({ count: Number(v) })} icon={<Layers className="size-3.5" />} options={["1", "2", "3", "4"].map((v) => ({ value: v, label: v }))} />
              </>
            )}
            {kind === "video" && video && (
              <>
                <ModelPicker kind="video" models={models} value={video.model.id} onChange={(id) => set(videoModelChange(models, s, id, credits?.left))} />
                <Select label="Length" value={String(video.seconds)} onChange={(v) => set({ seconds: Number(v) })} icon={<Clock className="size-3.5" />} options={video.model.durations.map((d) => ({ value: String(d), label: `${d}s` }))} />
                <Select label="Shape" value={video.aspect} onChange={(videoAspect) => set({ videoAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={video.model.aspects.map((v) => ({ value: v, label: v }))} />
                <Select label="Resolution" value={video.resolution} onChange={(resolution) => set({ resolution })} icon={<Monitor className="size-3.5" />} options={video.resolutions.map((v) => ({ value: v, label: v }))} />
                {video.model.audio && (
                  <button type="button" className={`chip ${video.sound ? "chip-active" : ""}`} onClick={() => set({ sound: !video.sound })} aria-pressed={video.sound}>
                    {video.sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />} Sound
                  </button>
                )}
              </>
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

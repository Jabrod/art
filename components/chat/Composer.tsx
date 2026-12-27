"use client"

/**
 * The composer: one block of the kind's pigment, with the other kinds behind it as divider tabs.
 * The chat, the Image, Video and Voice pages and a board's assistant all use it. Models and options come from
 * the API's model list (lib/maker.ts).
 */
import { useEffect } from "react"
import { ArrowUp, Brain, Clock, Gauge, Layers, Loader2, Lock, Mic, Monitor, RectangleHorizontal, Square, Volume2, VolumeX } from "lucide-react"
import { creditLabel, useApp } from "@/lib/app-state"
import { KIND, STUDIO_KINDS, type StudioKind } from "@/lib/kinds"
import { costOf, pickChat, pickImage, pickVideo, pickVoice, useMaker, videoLocked } from "@/lib/maker"
import type { MakeRequest } from "@/lib/making"
import type { ChatOptions, Models } from "@/lib/store"
import { ModelPicker } from "@/components/ui/ModelPicker"
import { Select } from "@/components/ui/Select"

/** The request the composer's current settings make, with the model's name for showing. */
export function buildRequest(kind: Exclude<StudioKind, "chat">, models: Models | null, text: string, boardId?: string | null): { request: MakeRequest; model: string; aspect?: string } | null {
  const s = useMaker.getState().s
  if (kind === "image") {
    const p = pickImage(models, s)
    return p ? { request: { kind, req: { boardId, prompt: text, model: p.model.id, aspect: p.aspect, count: p.count } }, model: p.model.label, aspect: p.aspect } : null
  }
  if (kind === "video") {
    const p = pickVideo(models, s)
    return p ? { request: { kind, req: { boardId, prompt: text, model: p.model.id, seconds: p.seconds, aspect: p.aspect, resolution: p.resolution, audio: p.sound } }, model: p.model.label, aspect: p.aspect } : null
  }
  const p = pickVoice(models, s)
  return p ? { request: { kind, req: { boardId, text, model: p.model.id, voice: p.voice } }, model: p.model.label } : null
}

const title = (v: string) => v.charAt(0).toUpperCase() + v.slice(1)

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
  inputRef: React.RefObject<HTMLTextAreaElement | null>
}

export function Composer({ kind, onKind, value, onChange, onSubmit, busy, onStop, chatModel, onChatModel, compact, rows = 3, inputRef }: Props) {
  const models = useApp((s) => s.models)
  const credits = useApp((s) => s.me?.credits)
  const openPlans = useApp((s) => s.openPlans)
  const { s, set } = useMaker()
  const image = pickImage(models, s)
  const video = pickVideo(models, s)
  const voice = pickVoice(models, s)
  const chat = models?.chat.find((m) => m.id === chatModel)
  const options = pickChat(chat, s)
  const setOption = (change: ChatOptions) => chat && set({ chat: { ...s.chat, [chat.id]: { ...options, ...change } } })
  const locked = kind === "video" && videoLocked(credits)
  const cost = costOf(kind, models, s, value.trim())
  const ready = kind === "chat" ? Boolean(chat) : kind === "image" ? Boolean(image) : kind === "video" ? Boolean(video) : Boolean(voice)
  const max = kind === "video" ? 2000 : kind === "chat" ? 40_000 : 4000

  // grow with the text
  useEffect(() => {
    const t = inputRef.current
    if (!t) return
    t.style.height = "auto"
    t.style.height = `${Math.min(t.scrollHeight, 260)}px`
  }, [value, kind, inputRef])

  return (
    <div data-kind={kind} className="w-full">
      {onKind && (
        <div className={`relative z-10 -mb-px flex items-end ${compact ? "gap-0.5 pl-3" : "gap-1 pl-4 sm:pl-6"}`} role="group" aria-label="Make">
          {STUDIO_KINDS.map((k) => {
            const Icon = KIND[k].icon
            const on = k === kind
            return (
              <button
                key={k}
                type="button"
                data-kind={k}
                aria-pressed={on}
                onClick={() => {
                  onKind(k)
                  inputRef.current?.focus()
                }}
                className={`on-kind flex items-center gap-1.5 rounded-t-2xl bg-(--kind) font-semibold text-on transition-[height] duration-200 focus-visible:relative focus-visible:z-10 ${compact ? "px-2.5 text-[12px]" : "px-3 text-[13px] sm:px-4 sm:text-[14px]"} ${on ? "h-11" : "h-9 hover:h-10"}`}
              >
                <Icon className="size-4" aria-hidden /> {KIND[k].label}
              </button>
            )
          })}
        </div>
      )}
      <div className="on-kind relative rounded-3xl bg-(--kind) p-2.5 text-on shadow-[var(--lift-high)] transition-colors duration-300 focus-within:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]">
        <textarea
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (value.trim() && ready && !busy && !locked && !onStop) onSubmit()
            }
          }}
          rows={compact ? 2 : rows}
          maxLength={max}
          placeholder={KIND[kind].placeholder}
          aria-label={KIND[kind].placeholder}
          className={`block w-full resize-none bg-transparent px-2.5 pt-1.5 font-medium text-on placeholder:text-on/75 scroll-thin ${compact ? "text-[15px] leading-6" : "text-[17px] leading-7"}`}
        />
        <div className="mt-2 flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {kind === "chat" && chat && (
              <>
                <ModelPicker kind="chat" models={models} value={chat.id} onChange={(id) => onChatModel?.(id)} />
                {options.effort && <Select on label="Effort" value={options.effort} onChange={(effort) => setOption({ effort })} icon={<Gauge className="size-3.5" />} options={(chat.efforts ?? []).map((v) => ({ value: v, label: title(v) }))} />}
                {options.thinking !== undefined && (
                  <button type="button" className={`chip-on ${options.thinking ? "!bg-on !text-(--kind)" : ""}`} aria-pressed={options.thinking} onClick={() => setOption({ thinking: !options.thinking })}>
                    <Brain className="size-3.5" /> Thinking
                  </button>
                )}
              </>
            )}
            {kind === "image" && image && (
              <>
                <ModelPicker kind="image" models={models} value={image.model.id} onChange={(imageModel) => set({ imageModel })} />
                <Select on label="Shape" value={image.aspect} onChange={(imageAspect) => set({ imageAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={image.model.aspects.map((v) => ({ value: v, label: v }))} />
                <Select on label="How many" value={String(image.count)} onChange={(v) => set({ count: Number(v) })} icon={<Layers className="size-3.5" />} options={["1", "2", "3", "4"].map((v) => ({ value: v, label: v }))} />
              </>
            )}
            {kind === "video" && video && (
              <>
                <ModelPicker kind="video" models={models} value={video.model.id} onChange={(videoModel) => set({ videoModel })} />
                <Select on label="Length" value={String(video.seconds)} onChange={(v) => set({ seconds: Number(v) })} icon={<Clock className="size-3.5" />} options={video.model.durations.map((d) => ({ value: String(d), label: `${d}s` }))} />
                <Select on label="Shape" value={video.aspect} onChange={(videoAspect) => set({ videoAspect })} icon={<RectangleHorizontal className="size-3.5" />} options={video.model.aspects.map((v) => ({ value: v, label: v }))} />
                <Select on label="Resolution" value={video.resolution} onChange={(resolution) => set({ resolution })} icon={<Monitor className="size-3.5" />} options={video.resolutions.map((v) => ({ value: v, label: v }))} />
                {video.model.audio && (
                  <button type="button" className={`chip-on ${video.sound ? "!bg-on !text-(--kind)" : ""}`} onClick={() => set({ sound: !video.sound })} aria-pressed={video.sound}>
                    {video.sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />} Sound
                  </button>
                )}
              </>
            )}
            {kind === "audio" && voice && (
              <>
                <ModelPicker kind="audio" models={models} value={voice.model.id} onChange={(voiceModel) => set({ voiceModel })} />
                {voice.voice && <Select on label="Voice" value={voice.voice} onChange={(v) => set({ voice: v })} icon={<Mic className="size-3.5" />} options={voice.model.voices.map((v) => ({ value: v, label: v }))} />}
              </>
            )}
          </div>
          {locked ? (
            <button type="button" onClick={() => openPlans()} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-on px-4 text-[14px] font-semibold text-(--kind)">
              <Lock className="size-4" /> See plans
            </button>
          ) : onStop ? (
            <button type="button" onClick={onStop} className="grid size-11 shrink-0 place-items-center rounded-full bg-on text-(--kind)" aria-label="Stop" title="Stop">
              <Square className="size-4 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={!value.trim() || !ready || busy}
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full bg-on text-[13px] font-semibold text-(--kind) transition-transform enabled:hover:scale-105 disabled:cursor-not-allowed disabled:bg-on/25 disabled:text-on"
              aria-label={kind === "chat" ? "Send" : `Make it${cost ? `, ${creditLabel(cost)}` : ""}`}
              title={kind === "chat" ? "Send" : "Make it"}
            >
              {cost !== undefined && value.trim() && <span className="pl-4">{creditLabel(cost)}</span>}
              {busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className={`size-5 ${cost !== undefined && value.trim() ? "mr-3" : ""}`} />}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

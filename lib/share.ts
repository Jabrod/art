"use client"

import type { AssetRef } from "@/lib/board"
import { useApp } from "@/lib/app-state"
import { copyPicture } from "@/lib/picture"

const say = (text: string, tone?: "ok" | "error") => useApp.getState().toast(text, tone)

export async function copyImage(asset: AssetRef) {
  try {
    await copyPicture(asset.url)
    say("Image copied.", "ok")
  } catch {
    say("This browser can't copy images. Download it instead.", "error")
  }
}

export async function copyLink(asset: AssetRef) {
  try {
    await navigator.clipboard.writeText(asset.url)
    say("Link copied. Anyone who has it can see the file.", "ok")
  } catch {
    say("The link couldn't be copied.", "error")
  }
}

/**
 * The picture as a design in the person's own Canva, which comes back to the Library with Return. Where Canva isn't
 * connected, it opens an empty design and the picture travels on the clipboard.
 */
export async function toCanva(asset: AssetRef) {
  if (useApp.getState().models?.features?.includes("canva")) {
    const tab = window.open(`/api/art/canva/open?asset=${encodeURIComponent(asset.id)}`, "_blank")
    if (!tab) say("Allow pop-ups for this site, then try again.", "error")
    return
  }
  try {
    await copyPicture(asset.url)
  } catch {
    return say("This browser can't copy images. Download it, then add it in Canva.", "error")
  }
  const tab = window.open("https://canva.new", "_blank")
  if (tab) tab.opener = null
  say(tab ? "Image copied. Paste it into your Canva design." : "Image copied. Open canva.com and paste it into a design.", "ok")
}

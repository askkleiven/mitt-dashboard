/**
 * A tiny shared store for JARVIS's voice state, so other views (like the JARVIS HQ sphere)
 * can follow what he is doing (listening, thinking, speaking) and react to every spoken word.
 */
import { useSyncExternalStore } from 'react'

export type JPhase = 'idle' | 'listening' | 'thinking' | 'answering' | 'speaking' | 'done' | 'error'
export type JState = { phase: JPhase; heard: string; answer: string; error: string; typing: boolean }

let state: JState = { phase: 'idle', heard: '', answer: '', error: '', typing: false }
const subs = new Set<() => void>()

export const jarvisBus = {
  get: () => state,
  set(p: Partial<JState>) {
    const n = { ...state, ...p }
    if ((Object.keys(n) as (keyof JState)[]).every((k) => n[k] === state[k])) return
    state = n; subs.forEach((f) => f())
  },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** time (performance.now) of the latest spoken word, used to make the sphere pulse */
  lastWord: 0,
  word() { this.lastWord = performance.now() },
  /** ask VoiceAsk to start/stop listening, or to answer a typed question */
  talk() { window.dispatchEvent(new Event('jarvis-talk')) },
  ask(text: string) { window.dispatchEvent(new CustomEvent('jarvis-ask', { detail: text })) },
  stop() { window.dispatchEvent(new Event('jarvis-stop')) },
}

export function useJarvis() {
  return useSyncExternalStore(jarvisBus.subscribe, jarvisBus.get)
}

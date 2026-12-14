import { useEffect, useState } from 'react'

export type VoiceLang = 'nb-NO' | 'en-US'
export const VOICE_LANGS: { id: VoiceLang; label: string }[] = [{ id: 'nb-NO', label: 'Norsk' }, { id: 'en-US', label: 'English' }]

const get = (k: string, d: string) => localStorage.getItem(k) ?? d
export function voicePrefs() {
  return { lang: get('gd.voiceLang', 'nb-NO') as VoiceLang, voice: get('gd.voiceName', ''), speak: get('gd.speak', '1') === '1', rate: Number(get('gd.voiceRate', '1.05')) }
}
export function setVoicePref(k: 'voiceLang' | 'voiceName' | 'speak' | 'voiceRate', v: string) {
  localStorage.setItem('gd.' + k, v)
  window.dispatchEvent(new Event('gd-voice'))
}
export function useVoicePrefs() {
  const [p, setP] = useState(voicePrefs)
  useEffect(() => { const f = () => setP(voicePrefs()); window.addEventListener('gd-voice', f); return () => window.removeEventListener('gd-voice', f) }, [])
  return p
}

export function useVoices() {
  const [v, setV] = useState<SpeechSynthesisVoice[]>(() => (typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : []))
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const f = () => setV(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', f); f()
    return () => speechSynthesis.removeEventListener('voiceschanged', f)
  }, [])
  return v
}

/** Best voice for a language: the chosen one, else a natural/online voice, else any voice for the language. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: VoiceLang, name: string) {
  const chosen = voices.find((v) => v.name === name)
  if (chosen) return chosen
  const base = lang.slice(0, 2)
  const same = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang.toLowerCase()) || v.lang.toLowerCase().startsWith(base) || (base === 'nb' && /^(no|nn)/i.test(v.lang)))
  const score = (v: SpeechSynthesisVoice) => (/natural|online|neural/i.test(v.name) ? 4 : 0) + (/male|guy|finn|ryan|davis|andrew|christopher/i.test(v.name) ? 1 : 0) + (v.localService ? 0 : 1)
  return same.sort((a, b) => score(b) - score(a))[0] ?? null
}

export function speechText(md: string) {
  return md
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, '')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/[*_~#]/g, '')
    .replace(/(^|\n)\s*,\s*/g, '$1')
    .replace(/,\s*(?=\n|$)/g, '.')
    .replace(/(\s*,\s*){2,}/g, ', ')
    .replace(/([.!?])\s*,/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export const SpeechRec: (new () => any) | undefined = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : undefined

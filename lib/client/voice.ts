'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { MessageDto, PublicSpirit } from '@/lib/types'

/**
 * Plays a Spirit's recording. Lines nobody recorded, and recordings that will not play, are read
 * aloud by the browser instead, tuned per Spirit.
 */

const LOWER = /\b(?:daniel|alex|fred|arthur|aaron|rishi|gordon|oliver|thomas|male|guy|davis|ryan|david|mark)\b/i
const HIGHER = /\b(?:samantha|karen|moira|tessa|serena|kate|ava|allison|zoe|female|aria|jenny|zira|susan|hazel)\b/i

function pickVoice(pitch: number): SpeechSynthesisVoice | null {
  const english = speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('en'))
  const wanted = pitch < 0.85 ? LOWER : HIGHER
  // "female" contains "male", so the word boundaries above matter.
  return english.find((voice) => wanted.test(voice.name)) ?? english.find((voice) => voice.default) ?? english[0] ?? null
}

/** About how long the browser takes over a line. */
const SPOKEN_MS = 3000

/** One voice at a time, wherever it was started. */
let silence: (() => void) | null = null

/** `note` is a recording of `text` made for this chat. */
export function useVoice(spirit: PublicSpirit, text: string, note: MessageDto['voice'] = null) {
  const { voicePitch: pitch, voiceRate: rate } = spirit
  const intro = text === spirit.voiceLine && spirit.voiceUrl ? { url: spirit.voiceUrl, ms: spirit.voiceMs ?? SPOKEN_MS } : null
  const recorded = note ?? intro
  const recording = recorded?.url ?? null
  const ms = recorded?.ms ?? SPOKEN_MS
  const [playing, setPlaying] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const audio = useRef<HTMLAudioElement | null>(null)

  const hush = useCallback(() => {
    clearTimeout(timer.current)
    audio.current?.pause()
    audio.current = null
    if ('speechSynthesis' in window) speechSynthesis.cancel()
  }, [])
  const stop = useCallback(() => {
    hush()
    setPlaying(false)
  }, [hush])

  // Leaving the screen stops the voice, whether the component unmounts or is only hidden.
  useEffect(() => hush, [hush])

  const speak = useCallback((): boolean => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false
    speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'
    utterance.pitch = pitch
    utterance.rate = rate
    utterance.voice = pickVoice(pitch)
    utterance.onend = stop
    utterance.onerror = stop
    speechSynthesis.speak(utterance)
    // Some browsers never fire `end`. People speak about fifteen letters a second.
    timer.current = setTimeout(stop, Math.max(SPOKEN_MS, (text.length / 15) * 1000) + 3000)
    return true
  }, [text, pitch, rate, stop])

  /** False when this browser cannot play it at all. Must be called from a tap. */
  const play = useCallback((): boolean => {
    silence?.()
    silence = stop
    if (!recording) {
      if (!speak()) return false
      setPlaying(true)
      return true
    }
    const element = new Audio(recording)
    audio.current = element
    element.onended = stop
    element.play().catch(() => {
      // Stopped by a second tap, not broken.
      if (audio.current !== element) return
      audio.current = null
      if (!speak()) setPlaying(false)
    })
    setPlaying(true)
    return true
  }, [recording, speak, stop])

  return { playing, play, stop, ms, isRecorded: recorded !== null }
}

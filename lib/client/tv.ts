'use client'

/**
 * The television's one loudspeaker. Phones only allow sound that a tap started, and remember that
 * per element, so the tap that opens the news starts it here and every later part uses it too.
 */
let speaker: HTMLAudioElement | undefined

export const tvSpeaker = () => (speaker ??= new Audio())

/** Must be called from the tap that opens the news. */
export function tuneIn(url: string | undefined) {
  if (!url) return
  const audio = tvSpeaker()
  audio.src = url
  // Refused or stopped: the programme notices, and goes on with captions.
  audio.play().catch(() => {})
}

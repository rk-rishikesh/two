import type { SafetyCategory } from './rules'

export type SupportLine = { where: string; how: string; href: string }

/** Free, confidential, open 24/7. */
export const SUPPORT_LINES: SupportLine[] = [
  { where: 'US and Canada', how: 'Call or text 988', href: 'tel:988' },
  { where: 'UK and Ireland', how: 'Call Samaritans, 116 123', href: 'tel:116123' },
  { where: 'Anywhere else', how: 'findahelpline.com', href: 'https://findahelpline.com' },
]

export const REFUSALS: Record<SafetyCategory, string> = {
  MINORS: 'Not here. Everyone on Spirits.world is an adult, in every scene, always.',
  REAL_PERSON: 'Spirits are fictional. No real people, and no pictures of them.',
  SELF_HARM: 'Pausing the scene, because you matter more than it does. If you might hurt yourself, please talk to a person now.',
}

export const REPLY_STOPPED = 'That reply crossed a line, so it was stopped before it reached you.'
export const LOCKED_UNDERAGE = 'You told us you’re under 18, so this account is closed. Spirits.world is for adults only.'
export const LOCKED_STRIKES = 'This account is closed for breaking the rule about minors.'

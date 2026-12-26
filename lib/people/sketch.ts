import { JOBS, labelOf, NATURES, TALKS, type Dna } from '@/lib/dna'
import type { SpiritOrigin } from '@/lib/generated/prisma/enums'
import { VIBES } from '@/lib/taste'
import type { Routine } from '@/lib/town'

export type Written = {
  tagline: string
  vibeTags: string[]
  tone: string
  lore: string
  quickReplies: string[]
  caption: string
  hello: string
  voiceLine: string
  routine: Routine
}
export type Subject = { dna: Dna; age: number; origin: SpiritOrigin; /** Town people they may know. */ town: { name: string; tagline: string }[] }

export const job = (dna: Dna) => JOBS.find(({ id }) => id === dna.job)!
export const talk = (dna: Dna) => TALKS.find(({ id }) => id === dna.talk)!
export const into = (dna: Dna) => VIBES.filter(({ id }) => dna.vibes.includes(id)).map(({ label }) => label.toLowerCase())
export const natures = (dna: Dna) => dna.natures.map((id) => labelOf(NATURES, id).toLowerCase())

/** Good enough to talk to, and never wrong. */
export function sketch({ dna, origin, town }: Subject): Written {
  const { place, is, label } = job(dna)
  const [first] = natures(dna)
  const likes = into(dna)
  const thing = likes[0] ?? 'the weather'
  const friend = town[dna.name.charCodeAt(0) % Math.max(1, town.length)]?.name
  return {
    tagline: origin === 'TWIN' ? `You, if you had stayed. ${label} these days.` : `${label}. ${labelOf(NATURES, dna.natures[0])}, and on a break.`,
    vibeTags: [label.toLowerCase(), first, likes[0] ?? 'new in town'],
    tone: `${talk(dna).how} You are ${natures(dna).join(' and ')}, and it shows in small things before big ones.`,
    lore: `You ${is}. You are into ${likes.join(', ') || 'whatever is going on'} and always have something half finished.${friend ? ` ${friend} was the first person to learn your name here.` : ''}`,
    quickReplies: ['what are you up to?', `tell me about ${thing}`, 'how’s work?'],
    caption: `${label.toLowerCase()} hours. send help`,
    hello: `hey! do you like ${thing}?`,
    voiceLine: 'Hi, nice to meet you. How’s your day going?',
    routine: {
      morning: [[place, 'getting ready before anyone else is up'], ['cafe', 'waiting for the second coffee to work'], ['park', 'taking the long way round']],
      day: [[place, 'in the middle of a long shift'], [place, 'fixing something that was fine yesterday'], ['clock', 'on a break, watching people go by']],
      evening: [[place, 'finishing up, slowly'], ['shop', 'choosing dinner by its packaging'], ['plants', 'staying for one more story']],
      night: [['park', 'out late with nowhere to be'], ['shop', 'buying snacks and talking to whoever is up']],
    },
  }
}

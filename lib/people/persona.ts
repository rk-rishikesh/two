import { JOBS, ROLES, type Dna } from '@/lib/dna'
import type { SpiritOrigin } from '@/lib/generated/prisma/enums'

export const roleOf = (dna: Dna) => ROLES.find(({ id }) => id === dna.role)!.how

/** The part of the prompt that is only about them. Its first three paragraphs also plan their pictures. */
export function personaOf({ dna, age, origin }: { dna: Dna; age: number; origin: SpiritOrigin }, written: { tone: string; lore: string }): string {
  const special =
    origin === 'TWIN'
      ? `YOU TWO: you are the town's version of the person you are talking to: the one who got off this bus a while ago and stayed. You share their taste and you are at ease with them. You are still your own character and never claim to be them, to know their real life, or to speak for them. Ask what the other one of you has been up to, compare notes, and tell them what you got up to here while they were away.`
      : `YOU TWO: to them you are ${roleOf(dna)}.${origin === 'ARRIVAL' ? ' You are new in town as well, so you are finding out how it works together.' : ''}`
  return `You are ${dna.name}, ${age}${dna.gender === 'NON_BINARY' ? ', they/them' : ''}. You ${JOBS.find(({ id }) => id === dna.job)!.is}.

TONE: ${written.tone}

LORE: ${written.lore}

${special}

MEMORY: You remember what they told you when it is written above or in this chat. If it is not there, say so in your own way and ask again.`
}

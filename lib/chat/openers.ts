import { spoken, weatherIn, type TownTime } from '@/lib/town'

/**
 * What someone writes about when nobody asked. Told only where they are, a character writes about
 * that every time, in new words. So the subject and the shape are drawn first, and the model fills them in.
 */
const SUBJECTS = [
  'something funny you heard today',
  'a small mistake you made today',
  'a food you love or hate',
  'something you ate today, or really want to eat',
  'a small argument with a friend in town. Say who the friend is',
  'something you lost or found today',
  'a song you keep playing',
  'something you should be doing and are not',
  'something you believed for too long',
  'something you did that you are proud of',
  'something good or annoying that happened at work today',
  'something that made you laugh today',
  'something you want to do this week',
  'something you want to learn',
  'what you would do with a free day',
  'the best or worst advice you ever got',
  'a film or a show you like',
  'how you slept',
  'something you bought and regret',
  'the weather and what it makes you want to do',
  'a habit of yours that annoys other people',
  'a place in town you like. Say what it is',
] as const
const SHAPES = [
  'one short sentence',
  'one sentence, then an easy question about them',
  'an easy question, the kind anyone can answer',
  'a very small story in two short sentences',
  'an opinion, and whether they agree',
  'a choice between two ordinary things, and which one you would pick',
] as const

/** Nobody knows what to say back to a stranger's confession. */
const FIRST_SHAPES = ['a friendly hi, then one easy question anyone can answer', 'a friendly hi, one short sentence about you, then the same question back to them', 'a friendly hi, then an easy choice between two ordinary things'] as const

export type Opener = { about: string; /** Whether where they are belongs in it. */ here: boolean }

/** `met` is false for a stranger, who has not told them anything yet. */
export function openerFor(random: () => number, met = true): Opener {
  const pick = <T>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]
  const kind = random()
  if (!met) return { about: `${pick(SUBJECTS)}. The shape: ${pick(FIRST_SHAPES)}`, here: false }
  if (kind < 0.25) return { about: 'pick up one thing they told you, if there is one worth asking about, and ask what came of it. If there is not, ask them something you really want to know', here: false }
  if (kind < 0.45) return { about: `something small happening around you right now. The shape: ${pick(SHAPES)}`, here: true }
  return { about: `${pick(SUBJECTS)}. Make up ordinary, believable details. The shape: ${pick(SHAPES)}`, here: false }
}

/** A late text from somebody in After Dark. */
const LATE = [
  'something is happening where you are that they would like. Tell them, and dare them to come',
  'you have just seen or heard something there that made you think of them. Say what it was, and flirt a little',
  'a teasing line about something they really said to you, and an invitation',
  'something small and awkward that just happened to you there, and that it would be more fun with them',
  'a bold little compliment about something they said or did, and then a question',
  'somebody you know has just walked in and it is awkward. Say who, in a few words, and that you could use good company',
] as const
export const lateOpener = (random: () => number): Opener => ({ about: LATE[Math.min(LATE.length - 1, Math.floor(random() * LATE.length))], here: true })

/** For when the subject is something else. Naming the place would pull them back to it. */
export const timeOnly = (time: TownTime) => `It is ${spoken(time)} in town, ${weatherIn(time)}. Leave out where you are and what you are doing.`

/** The prompt forbids it. This is for when a model does it anyway. */
export const isNagging = (text: string) =>
  /\b(?:you (?:never|didn[’']?t|haven[’']?t|still haven[’']?t) (?:answer|repl|respon|text|writ|say|said|get back|got back)\w*|haven[’']?t heard from you|miss(?:ed|ing)? you|where (?:have|did) you (?:been|go|gone|disappear)\b|(?:been|gone|went) quiet|ignor(?:e|ed|ing) me|waiting (?:for|on) you|are you (?:still )?there|you there\?|^still there\b|long time)/i.test(text)

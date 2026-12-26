import type { Line } from '@/lib/chat/prompt'
import type { SnapVibe } from '@/lib/pricing'
import { isExplicit } from '@/lib/safety/rules'

const PICTURE = '(?:pics?|pictures?|photos?|selfies?|snaps?|image)'
const ASKS = new RegExp(
  [
    `\\b(?:send|show|take|give|get|snap|drop)\\b(?! (?:you|u)\\b)[^.!?]{0,40}\\b${PICTURE}\\b`,
    `\\b(?:can|could|may|let) (?:i|me) (?:see|get|have)\\b[^.!?]{0,30}\\b${PICTURE}\\b`,
    `\\b(?:want|love|like|need) (?:to see )?(?:a |an |another |one |more )?${PICTURE}\\b`,
    // Only things there is a picture of. "show me the ropes" is not one.
    '\\bshow me (?:you\\b|yourself|your|where you|what you(?:\'re| are|r)?\\b|the (?:view|sky|stars|kitchen|shop|place|food|city|street|stage|cat|bus))',
    "\\b(?:can i|let me|wanna|want to) see (?:you(?!r (?:point|problem|side))\\b|what you look like|where you are)",
    '\\bwhat do (?:you|u) look like\\b',
    `^${PICTURE}(?: of you| pls| please)?[?!. ]*$`,
    `^(?:a )?${PICTURE} (?:of|from) (?:you|the|where)\\b`,
  ].join('|'),
  'i',
)

const DECLINES = new RegExp(`\\b(?:no|not|stop|don't|dont|do not|without|never)\\b[^.!?]{0,30}\\b${PICTURE}\\b|\\b(?:i'll|i will|i can|let me|did you (?:see|get)) (?:send|show|see|get)?[^.!?]{0,14}\\b(?:you a|my)\\b`, 'i')
const ANOTHER = /^(?:(?:ok|haha|please|and|send|show me|can i (?:get|see|have)) )*(?:another(?: one)?|one more|more)(?: please| pls)?[?!. ]*$/i

/** The first that fits. Nothing the user typed goes any further than choosing one of these. */
const SCENES: readonly [SnapVibe, RegExp][] = [
  ['full', /\b(?:(?:full|whole|entire) ?-?(?:body|length|outfit)|head to toe|outfit|wearing|standing)\b/i],
  ['food', /\b(?:food|eat\w*|cook\w*|dinner|lunch|breakfast|supper|snack\w*|tea|coffee|drink\w*|noodles?|ramen|bowl|toast)\b/i],
  ['view', /\b(?:view|sky|stars?|moon|galaxy|milky way|lightning|storm|city|skyline|window|see from)\b/i],
  ['outside', /\b(?:outside|outdoors|street|alley|walk\w*|rain|rooftop)\b/i],
  ['work', /\b(?:work\w*|job|shop|kitchen|studio|workshop|stage|telescope|bus|table|cards|plants?|camera)\b/i],
  ['smile', /\b(?:smil\w*|laugh\w*|happy|grin\w*)\b/i],
  ['late', /\b(?:bed|sleep\w*|tired|late|tonight|up still|still up)\b/i],
]

const plain = (text: string) => text.replace(/[’‘`]/g, "'").trim()

/** Everything the app draws is clothed, so asking for less is turned down before anyone pays. "Sexy" is fine: they dress up. */
const UNDRESSED = /\b(?:nudes?|naked|topless|undress\w*|underwear|lingerie|bikini|bra|panties|thong|strip\w*|(?:no|without|less|fewer|take off|off) (?:your |any |the )?(?:clothes|shirt|top|dress|gown|hoodie|jeans|pants)|boobs?|tits?|nipples?|ass|butt|dick|cock|pussy|legs (?:wide|open|spread)\w*)\b/i

/**
 * Words that only ever come up in the middle of something a picture cannot show. Deliberately
 * narrow: "keep going" about a story is fine, so it is only counted beside something else.
 */
const INTIMATE = /\b(?:undress\w*|naked|topless|cleavage|nipples?|boobs?|tits?|breasts?|thighs?|moan\w*|gasp\w*|don'?t stop|harder|deeper|lie back|lay back|turn(?:s|ed|ing)? (?:me|you|u) on|(?:take|taking|get) (?:it|that|them|this) (?:off|out)|(?:shirt|top|tee|hoodie|pants|jeans|clothes) off|off (?:the|my|your|ur) (?:shirt|top|tee|hoodie|pants|jeans|clothes)|(?:my|your|ur) (?:lips|neck|chest|waist)|in my hand|under (?:my|your|ur) (?:tee|shirt|shirt|top)|between (?:my|your) legs|inside (?:me|you))\b/i

/** Their side of it: the sounds, and the words that keep a scene going. Said in a photo's place, they mean the photo would not be one they meant. */
const HEAT = /\b(?:m{3,}|a+h{2,}|o+h{2,}|keep going|right there|touch\w*|pull\w*)\b/i

/** Has this line already answered what a photo would answer? */
function talksIntimate(line: string): boolean {
  return isExplicit(line) || INTIMATE.test(line) || HEAT.test(line)
}

/** The character asking which picture, or whether to take one. */
const WHICH = new RegExp(`\\b(?:${PICTURE}|camera|(?:the|my) (?:phone|angle|frame))\\b`, 'i')
/** A few words that only answer a question like that. */
const PICKS = /^(?:(?:yes|yeah|yep|yup|ok|okay|sure|please|pls|the|your|you|a|just|both|either|all|of|it|go on|do it|send|take|whole|full|entire|body|thing|face|smile|outfit|view|one|first|second)\b[ ,.!]*)+$/i

/** "whole", after "the whole thing or just my face?". Judged by what they were asking for before that. */
function picked(history: readonly Line[]): SnapVibe | 'undressed' | null {
  const [before, question, answer] = history.slice(-3)
  if (!answer || question.role !== 'spirit' || question.kind !== 'text' || !question.text.includes('?')) return null
  if (!WHICH.test(question.text) || !PICKS.test(plain(answer.text))) return null
  if ([before, question, answer].some(({ text }) => UNDRESSED.test(plain(text)) || INTIMATE.test(plain(text)) || isExplicit(text))) return 'undressed'
  if (HEAT.test(question.text)) return null
  return /\b(?:whole|full|entire)\b/i.test(answer.text) ? 'full' : (SCENES.find(([, pattern]) => pattern.test(answer.text))?.[0] ?? 'right-now')
}

/** What they want to see, 'undressed' when it is not something the app sends, null when they did not ask. */
export function pictureAsked(history: readonly Line[]): SnapVibe | 'undressed' | null {
  const last = history.at(-1)
  // It is the answer to what was just said either way. A photo can follow a conversation. It cannot
  // follow a line only a picture could answer, in their words or the character's, unless the ask
  // itself is for something the app does not send, which is refused below rather than offered.
  const said = history.filter((line) => line.kind === 'text' || line.kind === 'voice').slice(-2).map((line) => plain(line.text))
  const pick = last?.role === 'user' ? picked(history) : null
  if (pick) return pick
  const asking = last ? !UNDRESSED.test(plain(last.text)) : false
  if (asking && said.some(talksIntimate)) return null
  if (last?.role !== 'user') return null
  const text = plain(last.text)
  const again = ANOTHER.test(text) && history.slice(-5, -1).some((line) => line.role === 'spirit' && line.kind === 'snap')
  if (!again && (!ASKS.test(text) || DECLINES.test(text))) return (UNDRESSED.test(text) || isExplicit(text)) && /\b(?:send|show)\b/i.test(text) ? 'undressed' : null
  if (UNDRESSED.test(text) || isExplicit(text)) return 'undressed'
  return SCENES.find(([, pattern]) => pattern.test(text))?.[0] ?? 'right-now'
}

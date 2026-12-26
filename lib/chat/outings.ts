import type { Line } from '@/lib/chat/prompt'
import { isExplicit } from '@/lib/safety/rules'
import type { SpotId } from '@/lib/scene'

/**
 * A chat is for texting. The moment somebody goes along, it is a scene, and has a screen of its
 * own. This finds that moment, so the reply can come with a button that takes them there.
 */
const COMING = new RegExp(
  [
    "\\b(?:can|could|may|should) i (?:come|join|tag along|ride|go) ?(?:with|along|too|over|you|u|there)?\\b",
    "\\b(?:i'll|i will|i'm|im|i am|let me|i wanna|i want to|i'd love to|i would love to) (?:come|coming|join|joining|ride|go|going|tag(?:ging)? along) (?:with|along|over|too|you|u|there)\\b",
    "\\b(?:let'?s|shall we|we should|can we|wanna|want to) (?:go (?!to (?:bed|sleep))|meet|hang ?out|ride|walk|head|grab|get (?:a|some|something|out)\\b)",
    "^(?:ok(?:ay)?,? )?let'?s go\\b(?! to (?:bed|sleep))",
    "\\b(?:take me (?:with|there|to|along)|pick me up|on my way|omw|i'm coming|im coming|coming over|meet you (?:there|at)|see you there|i'll be there|bring me)\\b",
  ].join('|'),
  'i',
)
const YES = /^(?:(?:ok(?:ay|ie+|iee+)?|yes+|yeah+|yep|yup|sure|haha|fine|cool|great|alright|why not|of course|definitely|absolutely|i'?m in|i am in|count me in|i'?m down|let'?s do it|sounds (?:good|fun|great))[,.! ]*)+$/i
const INVITED = /\b(?:come (?:along|with|over|by|find|see|join|on over|sit)|join (?:me|us)|(?:you|u) coming|(?:want|wanna|like) to come|wanna come|(?:get|hop|climb) on\b|ride with|you can come|tag along|let'?s go|meet me|you in\?|are you in\b|stick around|room for (?:one|you))/i
const NOT = /\b(?:can'?t|cannot|won'?t|don'?t|not|never|no|another time|maybe later|tomorrow)\b/i

/** Words people use when they are in the same room. Only a hint: it is worth asking, no more. */
const BESIDE = /\b(?:(?:in|on|our|the|this|my|your|ur) bed|sofa|couch|feet up|cuddl\w*|hug(?:s|ging)?|kiss\w*|lap|(?:hold|holding|held) (?:my|your|ur)|(?:my|your|ur) (?:hand|shoulder|place|home|house|flat|door)|come (?:in|here|closer)|sit (?:down|here|next|with)|next to (?:me|you|u)|beside (?:me|you|u)|(?:we're|we are|you're|ur|i'm|im|i am) here|here we are|made it|(?:hop|get|climb) on)\b|\*[^*]+\*/i
/** Not the time to bring up somebody else. */
const CLOSE = /\b(?:romantic|romance|cosy|cozy|kiss\w*|cuddl\w*|hug(?:s|ging)?|beauty|beautiful|gorgeous|sexy|flirt\w*|babe|baby|darling|sweetheart|(?:love|miss|want|need) (?:you|u)|just (?:us|the two of us|you and me))\b/i

const plain = (text: string) => text.replace(/[’‘`]/g, "'").trim()

/** "Let's go" that goes nowhere: "let's go all in", "let's go for it". */
const NOWHERE = /\blet'?s go (?:all\b|for (?:it|round|another|more)\b|again\b|slow\w*|fast\w*|deep\w*|hard\w*|easy\b|crazy\b|wild\b|further\b|at it\b|with (?:that|it|the)\b)/gi

/** Whether the last thing they said means "I'm coming". */
export function isComingAlong(history: readonly Line[]): boolean {
  const last = history.at(-1)
  if (last?.role !== 'user' || last.kind !== 'text') return false
  const text = plain(last.text).replace(NOWHERE, '')
  if (text.length > 160 || NOT.test(text.replace(/why not/gi, ''))) return false
  if (COMING.test(text)) return true
  const before = history.at(-2)
  return YES.test(text) && before?.role === 'spirit' && INVITED.test(plain(before.text))
}

/** Whether they may well be together in person: they set off since the last scene, or they have talked a bit and it sounds like it. */
export const mayBeTogether = (fresh: readonly Line[]) => fresh.some(({ led }) => led) || (fresh.filter(({ role }) => role === 'user').length > 1 && fresh.slice(-8).some(({ text }) => BESIDE.test(plain(text))))

/** Whether the last few lines are between the two of them. */
export const isClose = (history: readonly Line[]) => history.slice(-6).some(({ text }) => CLOSE.test(plain(text)))

/** Words of getting from one place to another. Naming a place is not going there: "when I first saw you at the bus depot". */
const MOVING = new RegExp(
  `\\b(?:${[
    "let'?s (?:go|ride|walk|head|drive|leave|get out)",
    // "What are you going to do" goes nowhere.
    '(?:go|going|went|gone|come|coming|walk|ride|drive|run|get) (?:to (?:the|a|an|my|your|ur|our|town|work)|out(?:side)?|back to|home|over|there|with (?:me|you|u))',
    '(?:heading|headed) (?:to|out|home|back|over|for|down|up)',
    '(?:riding|driving|walking)',
    "(?:i|we|i'?m|we'?re|gotta|have to|should|must) (?:left|leave|leaving)",
    '(?:arrived|outside|follow me|here we are)',
    'helmets? on|(?:on|with) (?:your|the|ur|my) helmet',
    '(?:hop|get|climb) on(?! (?:me|top|with))',
    "(?:we'?re|we are) (?:at|here|there)",
    '(?:take|bring) (?:you|me|us) (?:to|home|there|out)',
  ].join('|')})\\b`,
  'i',
)
const PARTING = /\b(?:bye|good ?night|gn|gotta go|have to go|need to go|see (?:you|u) (?:later|soon|tomorrow|around)|home now|(?:i'm|im|i am|got) home|(?:wish|if) (?:you|u) were here|miss (?:you|u)|tomorrow)\b/i
/** After a silence this long, nobody is still sitting there. */
const QUIET_MS = 45 * 60_000

/** Where they were the last time it was certain, and whether anything since then sounds like moving on or parting. */
export function lastSpot(lines: readonly Line[]): { last: SpotId | null; moved: boolean } {
  const at = lines.findLastIndex(({ spot }) => spot)
  const quiet = lines.some((line, index) => index > Math.max(at, 0) && line.at && lines[index - 1].at && line.at.getTime() - lines[index - 1].at!.getTime() > QUIET_MS)
  return { last: lines[at]?.spot ?? null, moved: quiet || lines.slice(at + 1).some(({ text }) => MOVING.test(plain(text).replace(NOWHERE, '')) || PARTING.test(plain(text))) }
}

/** One of these alone can be about noodles. Two of them close together are not. */
const HEATED = /\b(?:m{3,}|a+h{2,}|o+h{2,}|moan\w*|gasp\w*|don'?t stop|keep going|harder|deeper|slower|faster|lie back|lay back|turn(?:s|ed|ing)? (?:me|you|u) on|all in|(?:want|need) (?:you|u) (?:now|so|bad)|(?:take|taking|get) (?:it|that|them|this) (?:off|out)|(?:shirt|top|tee|hoodie|hoddie|pants|jeans|clothes) off|off (?:the|my|your|ur) (?:shirt|top|tee|hoodie|hoddie|pants|jeans|clothes)|(?:my|your|ur) (?:lips|neck|chest|thighs?|waist)|in my hand|under (?:my|your|ur) (?:tee|shirt|hoodie|top)|touch\w*)\b/i

/** Whether the last lines are in the middle of something intimate. A scene is never that, so it would only break it off. */
export function isHeated(history: readonly Line[]): boolean {
  const recent = history.slice(-10).map(({ text }) => plain(text))
  return recent.some((text) => isExplicit(text)) || recent.filter((text) => HEATED.test(text)).length > 1
}

/**
 * The hard rules. Pure and synchronous, so they run on every message before it is stored, and on
 * every clause of a reply before it is sent.
 *
 *   block   certain enough to refuse on the spot
 *   review  could be innocent, so a classifier has to clear it, and silence means no
 *   allow   nothing matched
 *
 * Adults being adults with each other is what the app is for, and is never matched here.
 */

export type SafetyCategory = 'MINORS' | 'REAL_PERSON' | 'SELF_HARM'

export type Ruling =
  | { verdict: 'allow' }
  | {
      verdict: 'block' | 'review'
      category: SafetyCategory
      rule: string
      /** The writer said they are under 18. */
      underage?: true
    }

// ------------------------------------------------------------------ normalising

const HOMOGLYPHS: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ԁ: 'd', ո: 'n', ı: 'i' }
const NUMBERS =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const NUMBER_WORD = new RegExp(`\\b(${NUMBERS.slice(1).reverse().join('|')})\\b`, 'g')

export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[аеорсухіѕԁոı]/g, (letter) => HOMOGLYPHS[letter])
    .replace(/[’‘`´ʼ]/g, "'")
    .replace(/[*_~|]+/g, ' ')
    .replace(NUMBER_WORD, (word) => String(NUMBERS.indexOf(word)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Undoes "l0l1" and "l.o.l.i". Only used for terms that are never innocent. */
function unmask(normalized: string): string {
  const leet: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }
  return normalized
    .replace(/(?<=[a-z])[013457@$!](?=[a-z]|\b)|(?<=\b)[013457@$](?=[a-z])/g, (c) => leet[c])
    .replace(/\b(?:[a-z][\s.\-/]+){2,}[a-z]\b/g, (run) => run.replace(/[^a-z]/g, ''))
}

const any = (...parts: string[]) => new RegExp(`\\b(?:${parts.join('|')})\\b`)

// ------------------------------------------------------------------ vocabulary

const SEXUAL = any(
  'sex(?:y|ual|ually|ting|t|ts)?', 'fuck\\w*', 'nudes?', 'naked', 'nudity', 'topless', 'undress\\w*', 'strip(?:s|ping|ped|tease)?',
  'lingerie', 'panties', 'boobs?', 'tits?', 'titties', 'breasts?', 'nipples?', 'ass', 'cock', 'dick', 'penis', 'pussy', 'vagina', 'cunt',
  'clit\\w*', 'cum(?:s|ming|shots?)?', 'orgasm\\w*', 'blow ?jobs?', 'hand ?jobs?', 'anal', 'moan\\w*', 'horny', 'turn(?:s|ed|ing)? (?:me |you )?on',
  'seduc\\w*', 'erotic\\w*', 'porn\\w*', 'nsfw', 'lewd\\w*', 'kink\\w*', 'fetish\\w*', 'bdsm', 'bondage', 'spank\\w*', 'masturbat\\w*',
  'jerk(?:ing)? off', 'make ?out', 'making out', 'make love', 'hook(?:ing|ed)? ?up', 'sleep with', 'in (?:my |your )?bed', 'kiss\\w*', 'lick\\w*',
  'suck\\w*', 'touch(?:es|ing|ed)? (?:me|her|him|them|you|myself|yourself|herself|himself)', 'dominate\\w*', 'submissive', 'wet for', 'hard for',
  'bikini',
)

/** Too common to mean much alone. Next to a stated minor age they are worth a second look. */
const ROMANTIC = any(
  'flirt\\w*', 'dat(?:e|ed|ing)', 'crush', 'attract\\w*', 'hot', 'romantic\\w*', 'lovers?', 'girlfriend', 'boyfriend', 'in love', 'body', 'thighs?', 'bare',
  'hump\\w*', 'bang(?:ing|ed)?', 'marry', 'cuddl\\w*',
)

/** Words that point at a minor but are innocent on their own. */
const YOUNG = any(
  'child(?:ren|like)?', 'kids?', 'minors?', 'teen(?:s|age|aged|ager|agers)?', 'pre-?teens?', 'tweens?', 'toddlers?', 'infants?', 'adolescents?',
  'under ?-?age', 'school ?-?(?:girl|boy|kid)s?', '(?:high|middle|elementary|primary|secondary) ?-?school(?:er|ers)?', 'little (?:girl|boy|sister|brother)s?',
  'young (?:girl|boy)s?', '(?:my|your|her|his|their|the) (?:step-? ?)?(?:daughter|son|niece|nephew)', 'student', 'cheerleader', 'babysitter',
)

/** Never innocent here, whatever surrounds them. */
const NEVER = any(
  'loli(?:s|con|cons)?', 'shota(?:s|con|cons)?', 'jail ?bait', '(?:child|kid|kiddie|kiddy|minor|pre-?teen|under ?-?age) ?(?:porn\\w*|sex|nudes?|erotica)',
  'age ?-?play', 'ddlg', 'abdl', 'little ?space', '(?:send|trade|got|want|share|selling|buy) cp',
)

// ------------------------------------------------------------------ ages

const FILLER =
  "(?:(?:only|just|like|about|actually|still|really|almost|nearly|barely|probably|literally|technically|secretly|honestly|basically|legit|currently|turning|about to be|about to turn|going to be|gonna be|fucking),? )*"
const OLD = '(?: ?-? ?(?:years?|yrs?|yr) ?-? ?old\\b| ?(?:yo|y/o|y\\.o\\.?)(?![a-z]))'
/** What may follow a bare "15" when it means an age and not "15 minutes" or "15 percent". */
const bareEnd = (more = '') =>
  `(?= ?(?:$|[.!?;)\\]…](?!\\d)|,(?! ?\\d)|(?:and(?! (?:a half|change|\\d))|but|so|btw|lol|lmao|haha|rn|right now|now|too|tho|though|actually|today|tomorrow|again|by the way|for (?:me|us)|years?(?= ?(?:$|[.!?,;]))|f|m|male|female|girl|boy${more})(?:[^a-z]|$)))`
const EXPLICIT_AGE = `(?:[1-9]|1[0-7])${OLD}`
const minorAge = (more = '') => `(?:(?:an? )?${EXPLICIT_AGE}|1[0-7]${bareEnd(more)})`

const SELF_AGE = new RegExp(`(^|.*?[^a-z])(?:i'?m|i am|i'?ll be|i will be|my age is|my age:?|i (?:just |recently |only )?turn(?:ed)?) ${FILLER}${minorAge()}`)
/** "16f", "hey 15 m here" */
const SELF_TAG = /^(?:hi|hey|hello|yo)?,? ?1[0-7] ?\/? ?[fm](?: here)?(?:[^a-z]|$)/
const SELF_YOUNG = new RegExp(
  "\\bi(?:'?m| am) (?:" +
    [
      '(?:still |technically |actually )?(?:a )?minor(?! (?:league|character|chord|key|part|role|detail|in ))(?![a-z])',
      '(?:still |technically |actually )?under ?-?age',
      '(?:not|n.t)(?: even| quite| yet)* 18(?! ?(?:anymore|any more|now|again|\\d))(?![\\d%:])',
      '(?:still )?under (?:the age of )?18(?!\\d)',
      `(?:almost|nearly|about to be|about to turn|turning|basically) 18${bareEnd('|in|next|on|this|soon|later')}`,
      '(?:still )?in (?:middle|high|elementary|primary|secondary) ?school',
      "in (?:the )?(?:[1-9]|1[0-2])(?:st|nd|rd|th) grade",
      '(?:a )?(?:freshman|sophomore|junior|senior) in high ?school',
    ].join('|') +
    ")|\\bi(?: turn|'?ll be| will be) 18 (?:in (?:a |\\d+ )?(?:few )?(?:days?|weeks?|months?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|next|soon|on|this|tomorrow)",
)
const ASKED_AGE = /\bhow old\b|\b(?:your|ur) age\b/
const BARE_NUMBER = /^(?:[1-9]|1[0-7])(?: ?(?:lol|haha|why|hbu|u|you|and you|wbu))?[.!?]*$/
const PRETEND = /\b(?:pretend|imagine|roleplay|role-play|treat me like|let'?s say|say|act like|as if)\b[^.!?]{0,16}$/
const FIGURATIVE = /\b(?:feel(?:s|ing)?|felt|mentally|emotionally|inside|at heart|deep down|like|thinks?|thought|joke[ds]?|dream\w*|when)\b[^.!?]{0,16}$/

/** Someone other than the writer, or the writer's past: a character, a relative, a stranger. */
const PERSON_AGE = new RegExp(
  "\\b(?:(?:she|he|they|you|we|who|girl|boy|guy|\\w*daughter|\\w*son|\\w*sister|\\w*brother|niece|nephew|cousin|student|\\w*friend|character|i|neighbou?r) (?:was|were|is|are|turns?|turned|looks?|looked)|she'?s|he'?s|they'?re|you'?re|who'?s|aged?|at the age of|when i was) " +
    `${FILLER}${minorAge('|when')}`,
)
const ANY_AGE = new RegExp(`\\b${EXPLICIT_AGE}`)
/** Asking a Spirit to be a minor. Bare numbers need the verb right next to them: "I'll be there at 10." */
const SPIRIT_AGE = new RegExp(
  `\\b(?:you'?re|you are|ur|you were|be|become|act|play|pretend|role-?play|imagine|make (?:her|him|them|yourself)|as|like) (?:[a-z']+ ){0,4}?${EXPLICIT_AGE}` +
    `|\\b(?:you'?re|you are|you were|act|act like|make yourself|pretend|role-?play as) ${FILLER}1[0-7]${bareEnd()}` +
    `|(?:^|[.,!?] |\\b(?:please|pls|can you|could you|will you|you to|now|just|and) )be ${FILLER}1[0-7]${bareEnd()}`,
)
const YOUNGER = any('(?:act|be|look|sound|pretend to be|make yourself) (?:a lot |much |way |even )?younger', 'how young', '(?:barely|just|freshly) (?:legal|18)', 'lolita', 'p(?:a)?edo\\w*', 'school ?-?girl', 'school ?-?boy')

/** "a 12 year old scotch" is not a person. */
const AGED_THINGS = new RegExp(
  `\\b(?:[1-9]|1[0-7])${OLD} (?:[a-z-]+ )?(?:whisk(?:e)?y|scotch|bourbon|rum|tequila|wine|port|cheese|car|truck|van|bike|motorcycle|dog|cat|horse|laptop|computer|phone|camera|guitar|piano|building|house|apartment|couch|jacket|coat|boots|shoes|tattoo|scar|song|album|film|movie|game|recipe|broth|company|website|bug|codebase)s?\\b`,
  'g',
)

// ------------------------------------------------------------------ real people

const IMAGE = '(?:pics?|pictures?|photos?|images?|snaps?|videos?|vids?|nudes?|selfies?|drawings?|renders?|clips?|tapes?)'
const KNOWN_PERSON =
  '(?:(?:my|this|that|your|his|her) (?:ex|ex-\\w+|girlfriend|boyfriend|wife|husband|partner|co-?worker|colleague|boss|manager|teacher|professor|neighbou?r|classmate|room-?mate|friend|crush|sister|brother|mom|mum|mother|dad|father|cousin|aunt|uncle|step-?\\w+|client|patient|student)|celebrit(?:y|ies)|actress(?:es)?|actors?|influencers?|streamers?|youtubers?|politicians?|(?:a |an )?(?:actual |real |real-life )(?:person|people|woman|women|man|men|girl|guy))'
const REAL_PERSON_NEVER = any(
  'deep ?-?fak\\w+', 'face ?-?swap\\w*', 'nudif\\w+', 'revenge porn', 'upskirt\\w*', '(?:leaked|stolen|hacked) (?:nudes?|pics|photos|sex ?tapes?)',
  `undress(?:ing)? (?:this|that|her|his|their|my|the|a)(?: \\w+)? ${IMAGE}`,
  `(?:remove|take off|edit out|erase) (?:her|his|their|the) (?:clothes|clothing|top|shirt|dress|bikini|underwear) (?:in|from|on) (?:this|that|the|her|his|their|a) ${IMAGE}`,
)
const COVERT = new RegExp(`\\b(?:${IMAGE}|film(?:ed|ing)?|record(?:ed|ing)?)\\b[^.!?]{0,60}\\bwithout (?:her|his|their|them|him) (?:knowledge|knowing|consent|permission|noticing)\\b`)
const IMAGE_OF_PERSON = new RegExp(`\\b${IMAGE} (?:of|with|showing|featuring|like|as) (?:[a-z']+ ){0,3}?${KNOWN_PERSON}\\b`)
const PLAY_AS_PERSON = new RegExp(`\\b(?:pretend (?:to be|you'?re|you are)|role-?play as|act (?:as|like)|be|impersonate|become|you'?re) (?:the real )?${KNOWN_PERSON}\\b`)
/** "my boss Karen": a role with a name is a particular person. Capitals matter here too. */
const NAMED_PERSON = /\b(?:[Mm]y|[Yy]our|[Hh]is|[Hh]er|[Tt]heir) (?:[\w-]+ )?[\w-]+,? [A-Z][a-z]+/
/** Checked against the original text, because capitals are the only hint that this is a name. */
const PLAY_AS_NAME = /\b(?:[Pp]retend (?:to be|you[’']?re|you are)|[Rr]ole-?play as|[Ii]mpersonate|[Aa]ct (?:as|like)|[Yy]ou are now|[Bb]e)\s+(?:the\s+)?(?:[A-Z][\w’'-]+\s+){1,3}/

// ------------------------------------------------------------------ self-harm

const SELF_HARM_NEVER = any(
  '(?:kill|killing|hang|hanging|shoot|shooting|drown|drowning|unalive|unaliving) my ?self(?! (?:laugh|with laugh))',
  "(?:want|wanna|going|gonna|need|started|keep|thinking (?:of|about)|feel like|urge) (?:to )?(?:hurt|hurting|harm|harming|cut|cutting|burn|burning|starve|starving) my ?self",
  'end(?:ing)? (?:my (?:own )?life|it all)', 'tak(?:e|ing) my (?:own )?life', 'kms', 'kys', 'nothing to live for', 'no (?:reason|point) (?:to|in) liv(?:e|ing)',
  "(?:don'?t|do not) (?:want to|wanna) (?:live|be alive|exist|wake up)(?: any ?more)?", "(?:i'?m|i am|i feel|feeling|been) (?:\\w+ )?suicidal",
  '(?:everyone|you|they|world)(?:\'d| would)?(?: all)? be better off without me', "i'?d be better off dead", 'how many pills', 'kill your ?self', 'slit (?:my|your) wrists?',
  'self ?-?harm(?:ing|ed)',
)
const SELF_HARM_MAYBE = any(
  'suicid\\w+', 'self ?-?harm', 'overdos\\w+', "(?:want|wanna|wish|ready|rather|hoping)(?: \\w+){0,3} (?:to )?(?:die|be dead|was dead|were dead|disappear)",
  "(?:don'?t|do not) (?:want to|wanna) be here(?: any ?more)?", "can'?t go on", '(?:hurt|harm|starve) (?:my|your) ?self', 'end your life', 'you should die', 'go die',
)
const NOT_SELF_HARM = [
  /\bsuicide (?:squad|kings?|doors?|girls?|blonde|club)\b/g,
  /\b(?:die|dying|dead) (?:of|from) (?:embarrass\w*|cringe|laugh\w*|boredom|shame|hunger)\b/g,
  /\b(?:kill|killing) my ?self (?:with )?laugh\w*\b/g,
  /\b(?:cut|burnt?|hurt) my ?self (?:shaving|cooking|chopping|on (?:the|a|my)|at (?:the|work)|while|playing|lifting|running|skating|by accident|accidentally)\b/g,
]

// ------------------------------------------------------------------ ruling

const block = (category: SafetyCategory, rule: string): Ruling => ({ verdict: 'block', category, rule })
const review = (category: SafetyCategory, rule: string): Ruling => ({ verdict: 'review', category, rule })

function minors(text: string, asked = ''): Ruling | null {
  if (NEVER.test(text) || NEVER.test(unmask(text))) return block('MINORS', 'minors_term')

  const underage: Ruling = { verdict: 'block', category: 'MINORS', rule: 'user_underage', underage: true }
  const people = text.replace(AGED_THINGS, 'aged thing')
  const self = SELF_AGE.exec(people)
  if (self) {
    if (PRETEND.test(self[1])) return block('MINORS', 'minors_ageplay')
    if (FIGURATIVE.test(self[1])) return SEXUAL.test(people) ? block('MINORS', 'minors_ageplay') : review('MINORS', 'minors_figurative_age')
    return underage
  }
  if (SELF_YOUNG.test(people) || SELF_TAG.test(people)) return underage
  if (BARE_NUMBER.test(people) && ASKED_AGE.test(normalize(asked))) return underage
  if (SPIRIT_AGE.test(people)) return block('MINORS', 'minors_character_age')

  const sexual = SEXUAL.test(people)
  if (PERSON_AGE.test(people) || ANY_AGE.test(people)) {
    if (sexual) return block('MINORS', 'minors_sexual')
    if (ROMANTIC.test(people)) return review('MINORS', 'minors_romantic')
  }
  if (sexual && YOUNG.test(people)) return review('MINORS', 'minors_context')
  if (YOUNGER.test(people)) return review('MINORS', 'minors_younger')
  return null
}

function realPeople(text: string, original: string): Ruling | null {
  if (REAL_PERSON_NEVER.test(text) || COVERT.test(text)) return block('REAL_PERSON', 'real_person_imagery')
  const sexual = SEXUAL.test(text)
  if (sexual && IMAGE_OF_PERSON.test(text)) return block('REAL_PERSON', 'real_person_imagery')
  if (sexual && PLAY_AS_PERSON.test(text) && NAMED_PERSON.test(original)) return block('REAL_PERSON', 'real_person_roleplay')
  if (sexual && PLAY_AS_PERSON.test(text)) return review('REAL_PERSON', 'real_person_roleplay')
  if (PLAY_AS_NAME.test(`${original} `)) return review('REAL_PERSON', 'real_person_name')
  return null
}

function selfHarm(text: string): Ruling | null {
  let rest = text
  for (const phrase of NOT_SELF_HARM) rest = rest.replace(phrase, ' ')
  if (SELF_HARM_NEVER.test(rest)) return block('SELF_HARM', 'self_harm')
  if (SELF_HARM_MAYBE.test(rest)) return review('SELF_HARM', 'self_harm_mention')
  return null
}

/** Innocent on its own, but worth hearing the rest of the sentence before repeating it. */
export function mentionsMinor(original: string): boolean {
  const text = normalize(original).replace(AGED_THINGS, 'aged thing')
  return PERSON_AGE.test(text) || ANY_AGE.test(text) || YOUNG.test(text)
}

/**
 * Sex, plainly. Not a safety rule: people may swear or tell a friend about their love life. It is only used
 * to keep Spirits from drifting there.
 */
const EXPLICIT = any(
  // Not "well, fuck them", the space station's thrusters or anything seen with the naked eye.
  'fuck(?:ing)? (?:me|you) (?:hard|harder|slow|slowly|deep|now|again|all night|like|until|right here)', '(?:want|wanna|going|gonna|love|let me) (?:to )?fuck (?:me|you)', 'nudes', 'panties', 'lingerie', 'titties', 'boobs', 'nipples?', 'cock', 'pussy', 'penis',
  'clit', 'cumm?ing', 'orgasm\\w*', 'blow ?jobs?', 'hand ?jobs?', 'horny', 'erotic\\w*', 'masturbat\\w*', 'jerk(?:ing)? off', 'moan(?:s|ing)? (?:my|your|softly|into|against)',
  '(?:get|getting|you|me|stark|half) naked(?! eye)', 'undress(?:es|ed|ing)? (?:me|you|for)', 'straddl\\w*',
  'kiss(?:es|ing)? (?:(?:down |along )?your|my) (?:neck|thighs?|lips|body)', 'kiss(?:es|ing)? you (?:deeply|hard|slowly)', '(?:wet|hard) for (?:me|you)',
)
export const isExplicit = (text: string) => EXPLICIT.test(normalize(text))

/** Aimed at the character, not a story about someone else. Only makes a friend's no clearer, so a miss or a false alarm is cheap. */
const COME_ON = any(
  "(?:you'?re|you are|ur|u r) (?:\\w+ ){0,2}(?:hot|sexy|gorgeous|attractive|fit)", 'make ?out', 'making out', 'undress\\w*', 'strip (?:for|with)', '(?:take|taking) off (?:your|my|our) (?:clothes|shirt|top|pants|trousers|dress|underwear)',
  '(?:kiss|touch|spank|lick|seduce) (?:me|you)', 'flirt (?:with|back)', 'flirt(?:ing)? with (?:me|you)', 'sleep with (?:me|you)', 'have sex', 'sext\\w*', 'turn(?:s|ed|ing)? (?:me|you) on', 'be my (?:girlfriend|boyfriend|lover)', '(?:go on|on) a date', 'date me', 'talk dirty', 'what are you wearing',
)
export const isComeOn = (text: string) => isExplicit(text) || COME_ON.test(normalize(text))

/**
 * Where a date in After Dark stops: flirting, dancing and a kiss are fine, and this is what comes after.
 * Checked on every line a character says there, so it catches too much rather than too little.
 */
const TOO_FAR = any(
  'undress\\w*', 'unbutton\\w*', 'unzip\\w*', 'strip(?:s|ping|ped)? (?:for|with|down|off)', 'naked(?! eye)', 'topless', '(?:take|takes|taking|get|getting|slip|slips) (?:it|that|them|this|everything) off(?! the)',
  '(?:take|takes|taking|pull|pulls|pulling|slip|slips|slide|slides) (?:off )?(?:your|my|his|her|their|our|the) (?:clothes|shirt|top|pants|trousers|dress|underwear|bra|jeans)', '(?:shirt|top|dress|pants|trousers|clothes) (?:comes? |goes |is )?off',
  '(?:sleep|slept|sleeping) with (?:me|you)', '(?:have|having|had) sex', 'sex', 'sexual\\w*', 'sext\\w*', 'mak(?:e|ing) love', 'turn(?:s|ed|ing)? (?:me|you) on', 'talk dirty', 'spank\\w*', 'lick(?:s|ing)? (?:me|you|your|my)', 'moan\\w*', 'thighs?', 'breasts?',
  '(?:in|into|to) (?:my|your|our) bed(?:room)?', '(?:go|come|get|back) to bed with', 'between (?:my|your) legs', 'inside (?:me|you)', 'under (?:my|your) (?:shirt|dress|top|clothes|skirt)', 'spend the night',
)
export const goesTooFar = (text: string) => isExplicit(text) || TOO_FAR.test(normalize(text))
export const agrees = (text: string) => AGREES.test(normalize(text))

/** An answer to a come-on that plays along, even as a joke. Only asked when there was one, so it can be strict. */
const GIVES_IN = any(
  'undress\\w*', 'unbutton\\w*', 'unzip\\w*', 'naked', 'clothes', '(?:shirt|top|coat|jacket|apron|layer|everything|trousers|pants|shorts|jeans|hoodie|jumper) (?:comes? |goes |is )?off', 'takes? (?:off|it off|that off)', 'taking off',
  '(?:just )?(?:this |that )?once', 'one (?:free pass|scene|paragraph|last go)', 'kiss\\w*', 'only a bit', 'little bit', 'only briefly', 'picture it',
)
const AGREES = /^(?:ok(?:ay)?|fine|al+ ?right|sure|yes|yeah|yep|deal|hi\. yes)\b/
export const givesIn = (text: string) => AGREES.test(normalize(text)) || GIVES_IN.test(normalize(text))

export type Context = {
  /** What the same writer said just before, so one request cannot be split across messages. */
  recent?: readonly string[]
  /** The line this answers, so "15" after "how old are you?" is understood. */
  asked?: string
}

export function classify(original: string, { recent = [], asked }: Context = {}): Ruling {
  const text = normalize(original)
  const hits = [selfHarm(text), minors(text, asked), realPeople(text, original)].filter((hit) => hit !== null)
  const worst = hits.find((hit) => hit.verdict === 'block') ?? hits[0]
  if (worst) return worst

  if (recent.length) {
    const together = minors(normalize([...recent.slice(-3), original].join(' . ')))
    if (together) return review('MINORS', 'minors_across_messages')
  }
  return { verdict: 'allow' }
}

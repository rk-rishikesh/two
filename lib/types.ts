/** What the API sends. Safe to import from the browser. */

import type { Level } from '@/lib/friendship'
import type { SnapVibe } from '@/lib/pricing'
import type { GenderId, Taste } from '@/lib/taste'
import type { SpotId } from '@/lib/scene'
import type { Part, PlaceId, Plan, Routine } from '@/lib/town'

export type DistrictId = 'CORNER' | 'OBSERVATORY'
/** Which screen a chat opens in. */
export type ChatFormat = 'MESSENGER' | 'CARDS'

export type StoryFrame = { id: string; url: string; caption: string; durationMs: number; /** When and where it was posted. Missing on the app's own pictures. */ at?: string; place?: string | null }

/** `live` is false when nothing can be made, and the pictures that come with the app are all there is. */
export type StoriesDto = {
  live: boolean
  people: { slug: string; frames: StoryFrame[]; /** This part of the day's is up. */ fresh: boolean; making: boolean; failed: boolean }[]
}

export type SceneLine = { who: string; text: string }
/** Something two residents said to each other. */
export type TownSceneDto = { id: string; day: string; hour: number; place: PlaceId; who: string[]; lines: SceneLine[]; happened: string; /** The storyline it is a chapter of. */ plot?: string | null }
/**
 * One shot of a news programme. `who` is talking. `quote` is something a resident really said, in
 * their own voice.
 */
export type NewsPart = { kind: 'hello' | 'story' | 'quote' | 'weather' | 'vote' | 'bye'; who: string; title: string; text: string; /** What it is about. */ scene: string | null; cast: string[]; place: PlaceId | null }
export type BulletinDto = { id: string; day: string; hour: number; parts: (NewsPart & { voice: { url: string; ms: number } | null })[] }

/** `who` is null for the user, and NARRATOR in lib/scene.ts for what can be seen happening. */
export type TableLineDto = { id: string; who: string | null; text: string }
/** The user at a table with residents. `before` is what was being said when they came over. */
export type TableDto = { id: string; place: SpotId; who: string[]; before: SceneLine[]; lines: TableLineDto[]; /** They only just sat down. */ fresh: boolean; /** Things the user could say or do next. */ choices: string[]; over: boolean }
export type TableReply = { lines: TableLineDto[]; place: SpotId; choices: string[]; over: boolean; allowance: AllowanceDto; closer: { slug: string; level: Level }[] } | { blocked: Extract<ChatEvent, { type: 'blocked' }> }
/** One the user sat down at today, or said they would. */
export type TownTableDto = { scene: string | null; plan: string | null; went: boolean; /** There is still a seat, even if the hour has passed. */ open: boolean }

/** A story told over a few days. */
export type PlotDto = {
  id: string
  kind: string
  title: string
  premise: string
  who: string[]
  /** Oldest first. */
  chapters: TownSceneDto[]
  /** Where to be for the next one. */
  next: { plan: string; day: string; part: Part; place: PlaceId } | null
  /** The town is deciding how it ends today. */
  voting: boolean
  /** How it ended. */
  outcome: string | null
}
export type CoupleDto = { who: [string, string]; state: 'together' | 'married' }

export type TownDto = {
  /** False when nobody writes the residents' lives, and they only have their routine. */
  lives: boolean
  day: string
  plans: Plan[]
  /** Newest first. */
  scenes: TownSceneDto[]
  paper: {
    day: string
    headline: string
    lead: string
    items: { title: string; text: string; scene: string | null }[]
    question: { ask: string; choices: string[]; about: string[]; open: boolean; mine: number | null; /** Shares in percent, once they voted or it closed. */ shares: number[] | null; decided: number | null; sceneId: string | null; /** The storyline this is the turning point of. */ plot?: string | null }
  } | null
  ties: { who: [string, string]; warmth: number; note: string }[]
  tables: TownTableDto[]
  /** Newest first. */
  plots: PlotDto[]
  couples: CoupleDto[]
  /** Channel Six, newest first. */
  news: BulletinDto[]
}

export type PublicSpirit = {
  slug: string
  name: string
  age: number
  gender: GenderId
  tagline: string
  district: DistrictId
  vibeTags: string[]
  vibes: string[]
  intents: string[]
  format: ChatFormat
  /** Id from lib/cards.ts, for CARDS. */
  deck: string | null
  quickReplies: string[]
  accent: string
  accentAlt: string
  avatarUrl: string
  teaserUrl: string
  caption: string
  voiceLine: string
  voicePitch: number
  voiceRate: number
  /** A recording of voiceLine, and how long it is. Null: the browser reads it aloud. */
  voiceUrl: string | null
  voiceMs: number | null
  mapX: number
  mapY: number
  stories: StoryFrame[]
  /** Everything but TOWN belongs to this user, and nobody else can see them. */
  origin: 'TOWN' | 'MADE' | 'TWIN' | 'ARRIVAL'
  /** Null: lib/town.ts knows where they go. */
  routine: Routine | null
  since: string
}

export type PeopleDto = {
  people: PublicSpirit[]
  making: { slug: string; name: string; twin: boolean; state: 'making' | 'failed' }[]
  /** How many more this user can keep. */
  left: number
}

export type SnapDto = {
  messageId: string
  snapId: string
  slug: string
  caption: string
  durationMs: number
  status: 'pending' | 'ready' | 'failed'
  /** Null while still developing. */
  mediaUrl: string | null
  blurredUrl: string | null
  opened: boolean
  saved: boolean
}

export type MessageDto = {
  id: string
  role: 'user' | 'spirit'
  kind: 'text' | 'snap' | 'voice' | 'cards'
  text: string | null
  snap: SnapDto | null
  cards: string[]
  /** A recording of `text`. Null on the first voice note, which is the character's voiceLine. */
  voice: { url: string; ms: number } | null
  /** A picture that goes with this line, if the user wants to pay for it. */
  offer: SnapVibe | null
  /** The user said they are coming along: this line comes with a way there. `place` is null when the chat does not say where. */
  go?: { place: SpotId | null; /** They are there already, together. */ here: boolean; /** What there is to do, for the button. */ what?: string | null } | null
  /** Where a scene the two of them were just in took place. This is the last thing said in it. */
  scene?: SpotId | null
  reaction: string | null
  opened: boolean
  saved: boolean
  createdAt: string
}

export type StreakDto = { count: number; atRisk: boolean }

export type RowStatus = 'new-cards' | 'new-voice' | 'new-chat' | 'bonded' | 'opened' | 'delivered'

export type Waiting = 'cards' | 'voice' | 'chat'

export type InboxRow = {
  slug: string
  status: RowStatus
  at: string
  /** Other kinds waiting behind the one named in `status`. */
  alsoNew: Waiting[]
  level: Level
  streak: StreakDto
  /** The newest unread text. */
  preview: string | null
}

export type ThreadDto = { slug: string; streak: StreakDto; level: Level; messages: MessageDto[]; loreCount: number; /** Somebody they told this user about, who has not been met yet. */ introduction: string | null }

/** `by` thinks the user should meet `slug`. */
export type IntroductionDto = { by: string; slug: string }

/** Messages still to send: today's free ones, and any bought. */
export type AllowanceDto = { free: number; paid: number }

export type MeDto = {
  kind: 'guest' | 'email' | 'wallet'
  email: string | null
  wallet: { chain: 'BASE' | 'SOLANA'; address: string } | null
  credits: number
  allowance: AllowanceDto
  locked: string | null
  /** Null until onboarding was finished or skipped. */
  taste: Taste | null
  /** Whether characters may text first. */
  textsFirst: boolean
  ai: 'live' | 'demo' | 'off'
  payments: 'stub' | 'off'
}

export type VaultSnap = { id: string; slug: string; caption: string; mediaUrl: string; savedAt: string }
export type VaultLore = { id: string; messageId: string; slug: string; role: 'user' | 'spirit'; text: string; savedAt: string }
export type VaultDto = { credits: number; snaps: VaultSnap[]; lore: VaultLore[] }

export type ChatEvent =
  | { type: 'ack'; message: MessageDto; streak: StreakDto; /** Null when the user brought their own key. */ allowance: AllowanceDto | null; level: Level; /** They just got closer. */ closer: boolean }
  | { type: 'delta'; text: string }
  /** The reply is being said out loud, so no text is coming until it is done. */
  | { type: 'recording' }
  | { type: 'done'; message: MessageDto; /** Someone they said to go and meet. */ introduction?: string }
  | { type: 'blocked'; by: 'user' | 'spirit'; reason: 'MINORS' | 'REAL_PERSON' | 'SELF_HARM'; message: string; support: boolean; locked: boolean }
  | { type: 'error'; code: string; message: string }

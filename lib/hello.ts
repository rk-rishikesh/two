import 'server-only'
import { homeOf, NIGHT_SPOTS, type NightSpotId } from '@/lib/after-dark'
import { whatsOn } from '@/lib/chat'
import { openerFor, timeOnly } from '@/lib/chat/openers'
import { buildMessages, tidyReply } from '@/lib/chat/prompt'
import { senderOf } from '@/lib/friends'
import { db } from '@/lib/db'
import type { Spirit, User } from '@/lib/generated/prisma/client'
import { aiMode, complete, forJob } from '@/lib/llm'
import { moderate } from '@/lib/safety'
import { goesTooFar, isComeOn, mentionsMinor } from '@/lib/safety/rules'
import { lastTableWith } from '@/lib/tables'
import { toTaste } from '@/lib/taste'
import { townTime } from '@/lib/town'
import { speechLine } from '@/lib/speech'

/** They are looking at "You've met Walt" meanwhile. Longer than this and it feels stuck. */
const PATIENCE_MS = 5_000

/** The first thing someone says to someone new. Falls back to the line everybody used to get. */
export async function hello(user: User, spirit: Spirit): Promise<string> {
  const spot = homeOf(spirit)
  const written = aiMode() !== 'live' ? null : await Promise.race([(spot ? greetAtNight(user, spirit, spot) : write(user, spirit)).catch(() => null), new Promise<null>((resolve) => setTimeout(resolve, PATIENCE_MS, null))])
  return written ?? spirit.greeting
}

/** Everyone comes in on the last bus, and it never makes it (lib/story.ts). The first person they meet knows. */
const BROKE_DOWN = {
  driver: 'you drove them here a few minutes ago on the old bus, its engine gave up just outside town, and you walked them in through the rain. Say one small thing about that, and ask how they are doing',
  town: 'the old bus they came in on broke down just outside town a few minutes ago, and Walt, who was driving, walked them in through the rain. You heard the bang from where you are. Say one small thing about that, in your own way, and ask how they are doing',
}
const JUST_NOW_MS = 30 * 60_000
const justArrived = async (user: User) => Date.now() - user.createdAt.getTime() < JUST_NOW_MS && (await db.match.count({ where: { userId: user.id } })) === 0

async function write(user: User, spirit: Spirit): Promise<string | null> {
  const opener = openerFor(Math.random, false)
  const cards = spirit.format === 'CARDS'
  const [sender, sat, ride] = await Promise.all([senderOf(user, spirit.id), lastTableWith(user, spirit.slug), justArrived(user)])
  const answer = await complete(
    {
      messages: buildMessages({
        persona: spirit.systemPrompt,
        speech: speechLine(spirit.slug, spirit.name, { typed: true }),
        name: spirit.name,
        reader: false,
        now: opener.here || sat ? await whatsOn({ user, match: { spirit, spiritId: spirit.id } }) : timeOnly(townTime(new Date(), user.timezone)),
        taste: user.tasteAt ? toTaste(user) : null,
        met: sat !== null,
        hello: sat && !cards ? 'you sat at a table together not long ago, and now they have come to find you. Pick up one thing that was really said there' : cards ? 'you have just laid one card face down on the table for them. Get them curious about it without saying what it is' : sender ? `${sender} told you about them and sent them over. Let them know you were half expecting them, and say one small, fond thing about ${sender}` : ride ? BROKE_DOWN[spirit.slug === 'walt' ? 'driver' : 'town'] : opener.about,
        lore: [],
        history: [],
      }),
      maxTokens: 120,
      temperature: 1,
      signal: AbortSignal.timeout(PATIENCE_MS),
    },
    forJob('friendly'),
  )
  const text = tidyReply(answer, spirit.name)
  if (!text || text.length > 260 || isComeOn(text) || mentionsMinor(text) || !(await moderate(text)).ok) return null
  return text
}

/** Somebody just walked up to them in After Dark. */
async function greetAtNight(user: User, spirit: Spirit, spot: NightSpotId): Promise<string | null> {
  const answer = await complete(
    {
      messages: buildMessages({
        persona: spirit.systemPrompt,
        speech: speechLine(spirit.slug, spirit.name),
        name: spirit.name,
        reader: false,
        taste: user.tasteAt ? toTaste(user) : null,
        evening: { scene: NIGHT_SPOTS[spot].scene, open: true },
        lore: [],
        history: [],
      }),
      maxTokens: 120,
      temperature: 1,
      signal: AbortSignal.timeout(PATIENCE_MS),
    },
    forJob('friendly'),
  )
  const text = tidyReply(answer, spirit.name)
  return text && text.length <= 260 && !goesTooFar(text) && !mentionsMinor(text) && (await moderate(text)).ok ? text : null
}

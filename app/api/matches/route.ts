import { after } from 'next/server'
import { z } from 'zod'
import { answer, receive } from '@/lib/chat'
import { json, readBody, route } from '@/lib/http'
import { bond, getInbox } from '@/lib/matches'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'

export const maxDuration = 60

const body = z.object({ slug: z.string().max(40), text: z.string().trim().min(1).max(500).optional() })

/** Spark. With `text`, the first message goes out too and is answered into the inbox. */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { slug, text } = await readBody(request, body)
  if (text) await enforceLimit(LIMITS.chat, user.id)

  const { created } = await bond(user, slug)
  let blocked = null
  if (text) {
    const result = await receive(user, slug, { text })
    if ('blocked' in result) blocked = result.blocked
    else after(() => answer(result.turn, { emit: () => {}, isWatching: () => false }))
  }
  const row = (await getInbox(user)).find((item) => item.slug === slug)!
  return json({ created, row, blocked }, { status: created ? 201 : 200 })
})

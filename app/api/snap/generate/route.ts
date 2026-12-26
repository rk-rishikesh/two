import { after } from 'next/server'
import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { SNAP_VIBES } from '@/lib/pricing'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'
import { fulfilSnap, requestSnap } from '@/lib/snaps'

export const maxDuration = 180

const slug = z.string().max(40)
const body = z.union([z.object({ slug, vibe: z.enum(SNAP_VIBES.map((vibe) => vibe.id)) }), z.object({ slug, offer: z.uuid() })])

/** Answers 202 at once. The snap develops in the background and turns up in the thread. */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const input = await readBody(request, body)
  await enforceLimit(LIMITS.snapRequest, user.id)
  const { snapId, credits, message } = await requestSnap(user, input.slug, 'offer' in input ? { offer: input.offer } : input.vibe)
  after(() => fulfilSnap(snapId))
  return json({ credits, message }, { status: 202 })
})

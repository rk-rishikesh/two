import { after } from 'next/server'
import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'
import { askForStory, getStories, makeStory } from '@/lib/stories'

export const maxDuration = 120

export const GET = route(async () => json(await getStories(await requireUser())))

/** Someone looked. If nobody has made this part of the day's story yet, it is made now, in the background. */
export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const { slug } = await readBody(request, z.object({ slug: z.string().max(40) }))
  await enforceLimit(LIMITS.storyAsk, user.id)
  const id = await askForStory(user, slug)
  if (id) after(() => makeStory(id))
  return json(await getStories(user), { status: 202 })
})

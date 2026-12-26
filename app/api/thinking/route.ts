import { z } from 'zod'
import { json, route } from '@/lib/http'
import { requireUser } from '@/lib/session'
import { thinkingToday, thoughtsOnQuestion, thoughtsOnScene } from '@/lib/thinking'

/** Who thought up one scene or one answer, or everything today. */
export const GET = route(async (request: Request) => {
  const user = await requireUser()
  const { scene, question } = z.object({ scene: z.uuid().optional(), question: z.uuid().optional() }).parse(Object.fromEntries(new URL(request.url).searchParams))
  if (scene) return json(await thoughtsOnScene(scene))
  if (question) return json(await thoughtsOnQuestion(user, question))
  return json(await thinkingToday())
})

import { introductionsFor } from '@/lib/friends'
import { json, route } from '@/lib/http'
import { getInbox } from '@/lib/matches'
import { requireUser } from '@/lib/session'

export const GET = route(async () => {
  const user = await requireUser()
  const [rows, introductions] = await Promise.all([getInbox(user), introductionsFor(user)])
  return json({ rows, introductions })
})

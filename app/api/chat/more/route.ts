import { buyMessages } from '@/lib/allowance'
import { json, route } from '@/lib/http'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'

/** Trades credits for messages past the daily free ones. They keep until used. */
export const POST = route(async () => {
  const user = await requireAdult()
  await enforceLimit(LIMITS.moreMessages, user.id)
  return json(await buyMessages(user))
})

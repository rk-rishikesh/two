import { ApiError, json, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { findSessionUser } from '@/lib/session'

/** Also answers for locked accounts, so the app can say why it is closed. */
export const GET = route(async () => {
  const user = await findSessionUser()
  if (!user) throw new ApiError(401, 'no_session', 'Confirm you’re 18 or over to come in.')
  return json(toMe(user))
})

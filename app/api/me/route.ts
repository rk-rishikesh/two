import { ApiError, json, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { findSessionUser } from '@/lib/session'

/** Also answers for locked accounts, so the app can say why it is closed. */
export const GET = route(async () => {
  const user = await findSessionUser()
  if (!user) throw new ApiError(401, 'no_session', 'Come into town first.')
  return json(toMe(user))
})

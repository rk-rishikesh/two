import { json, route } from '@/lib/http'
import { getThread } from '@/lib/matches'
import { requireUser } from '@/lib/session'

export const GET = route(async (_request: Request, { params }: RouteContext<'/api/matches/[slug]'>) => {
  const user = await requireUser()
  return json(await getThread(user, (await params).slug))
})

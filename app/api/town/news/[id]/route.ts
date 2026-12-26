import { serveAudio } from '@/lib/audio'
import { route } from '@/lib/http'
import { readNewsVoice } from '@/lib/life/news'
import { requireUser } from '@/lib/session'

/** One part of a bulletin, out loud. The same recording for everyone, and it never changes. */
export const GET = route(async (request: Request, { params }: RouteContext<'/api/town/news/[id]'>) => {
  await requireUser()
  return serveAudio(request, await readNewsVoice((await params).id), 'private, max-age=86400, immutable')
})

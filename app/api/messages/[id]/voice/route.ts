import { z } from 'zod'
import { serveAudio } from '@/lib/audio'
import { route } from '@/lib/http'
import { requireUser } from '@/lib/session'
import { readVoiceNote } from '@/lib/voice-notes'

export const GET = route(async (request: Request, { params }: RouteContext<'/api/messages/[id]/voice'>) => {
  const user = await requireUser()
  return serveAudio(request, await readVoiceNote(user, z.uuid().parse((await params).id)), 'private, no-store')
})

import { z } from 'zod'
import { route } from '@/lib/http'
import { requireUser } from '@/lib/session'
import { readStoryMedia } from '@/lib/stories'

export const GET = route(async (_request: Request, { params }: RouteContext<'/api/stories/[id]/media'>) => {
  const user = await requireUser()
  const bytes = await readStoryMedia(user, z.uuid().parse((await params).id))
  return new Response(bytes, {
    headers: { 'Content-Type': 'image/webp', 'Content-Length': String(bytes.byteLength), 'Cache-Control': 'private, max-age=600' },
  })
})

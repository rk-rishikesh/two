import { z } from 'zod'
import { route } from '@/lib/http'
import { requireUser } from '@/lib/session'
import { readSnapMedia } from '@/lib/snaps'

export const GET = route(async (_request: Request, { params }: RouteContext<'/api/snap/[id]/media'>) => {
  const user = await requireUser()
  const bytes = await readSnapMedia(user, z.uuid().parse((await params).id))
  return new Response(bytes, {
    headers: { 'Content-Type': 'image/webp', 'Content-Length': String(bytes.byteLength), 'Cache-Control': 'private, max-age=600' },
  })
})

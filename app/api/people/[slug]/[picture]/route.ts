import { route } from '@/lib/http'
import { readPicture } from '@/lib/people'
import { requireUser } from '@/lib/session'

export const GET = route(async (_request: Request, { params }: RouteContext<'/api/people/[slug]/[picture]'>) => {
  const user = await requireUser()
  const { slug, picture } = await params
  const bytes = await readPicture(user, slug, picture)
  // A new face has a new address.
  return new Response(bytes, { headers: { 'Content-Type': 'image/webp', 'Content-Length': String(bytes.byteLength), 'Cache-Control': 'private, max-age=86400' } })
})

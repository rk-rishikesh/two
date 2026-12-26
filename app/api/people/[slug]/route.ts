import { after } from 'next/server'
import { json, route } from '@/lib/http'
import { claimFace, getPeople, make, sayGoodbye } from '@/lib/people'
import { clientAddress } from '@/lib/rate-limit'
import { requireAdult, requireUser } from '@/lib/session'

export const maxDuration = 180

/** Another face, or another go. */
export const POST = route(async (_request: Request, { params }: RouteContext<'/api/people/[slug]'>) => {
  const user = await requireAdult()
  const slug = await claimFace(user, (await params).slug, await clientAddress())
  after(() => make(slug))
  return json(await getPeople(user), { status: 202 })
})

export const DELETE = route(async (_request: Request, { params }: RouteContext<'/api/people/[slug]'>) => {
  const user = await requireUser()
  await sayGoodbye(user, (await params).slug)
  return json(await getPeople(user))
})

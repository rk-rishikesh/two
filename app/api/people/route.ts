import { after } from 'next/server'
import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { createPerson, getPeople, make } from '@/lib/people'
import { bookArrival } from '@/lib/people/arrivals'
import { clientAddress } from '@/lib/rate-limit'
import { requireAdult, requireUser } from '@/lib/session'

export const maxDuration = 180

/** Everyone who belongs to this user. Coming back after a few days is also what brings somebody new. */
export const GET = route(async () => {
  const user = await requireUser()
  const coming = await bookArrival(user).catch((error) => (console.warn('[people] arrival', error instanceof Error ? error.message : error), null))
  if (coming) after(() => make(coming))
  return json(await getPeople(user))
})

export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { dna } = await readBody(request, z.object({ dna: z.unknown() }))
  const slug = await createPerson(user, dna, await clientAddress())
  after(() => make(slug))
  return json({ slug, ...(await getPeople(user)) }, { status: 202 })
})

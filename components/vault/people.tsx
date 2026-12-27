'use client'

import { UserRoundPlus } from 'lucide-react'
import { useState } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { remove } from '@/lib/client/api'
import { INBOX, PEOPLE, STORIES, usePeople, VAULT } from '@/lib/client/data'
import { ORIGINS } from '@/lib/origins'
import type { PeopleDto, PublicSpirit } from '@/lib/types'

/** Everyone who is in town because of you, and nobody else can see. */
export function YourPeople() {
  const { data } = usePeople()
  const { open } = useOverlays()
  if (!data) return null
  return (
    <section aria-labelledby="people-title">
      <h2 id="people-title" className="mb-5 text-center text-4xl font-bold tracking-tight lg:text-6xl">
        Made by you
      </h2>
      <p className="text-center text-white/80">Only you can see them. {data.people.length ? '' : 'Bring a friend, or a twin of yourself.'}</p>
      <ul className="mt-3 space-y-2">
        {data.making.filter(({ slug }) => !data.people.some((person) => person.slug === slug)).map(({ slug, name, state }) => (
          <li key={slug}>
            <button type="button" onClick={() => open({ kind: 'maker', slug })} className="flex min-h-14 w-full items-center rounded-2xl bg-card px-4 text-left">
              <span className="flex-1 font-semibold">{name}</span>
              <span className="text-sm text-muted">{state === 'making' ? 'On the way…' : 'Missed the bus. Try again'}</span>
            </button>
          </li>
        ))}
        {data.people.map((person) => (
          <Person key={person.slug} person={person} />
        ))}
      </ul>
      <button type="button" onClick={() => open({ kind: 'maker' })} className="btn btn-lit mx-auto mt-6 flex min-h-13 rounded-full px-8 text-lg">
        <UserRoundPlus aria-hidden className="size-5" /> Imagine someone
      </button>
    </section>
  )
}

function Person({ person }: { person: PublicSpirit }) {
  const { open, toast } = useOverlays()
  const { mutate } = useSWRConfig()
  const [asking, setAsking] = useState(false)
  const goodbye = async () => {
    try {
      await mutate(PEOPLE, await remove<PeopleDto>(`${PEOPLE}/${person.slug}`), { revalidate: false })
      await Promise.all([INBOX, VAULT, STORIES].map((key) => mutate(key)))
    } catch {
      setAsking(false)
      toast('That didn’t go through. Try again.')
    }
  }
  return (
    <li className="rounded-2xl bg-card p-3">
      <div className="flex items-center gap-3">
        <Avatar spirit={person} size={46} />
        <button type="button" onClick={() => open({ kind: 'maker', slug: person.slug })} aria-label={`See ${person.name}`} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block truncate font-semibold">
            {person.name}, {person.age}
          </span>
          <span className="block text-sm text-muted">{ORIGINS[person.origin]}</span>
        </button>
        {!asking && (
          <button type="button" onClick={() => setAsking(true)} aria-label={`Say goodbye to ${person.name}`} className="min-h-11 px-2 text-sm font-semibold text-muted">
            Say goodbye
          </button>
        )}
      </div>
      {asking && (
        <div className="mt-2">
          <p className="text-sm text-muted">{person.name} leaves town for good. Your chat, their pictures and what you saved go too.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setAsking(false)} className="btn btn-quiet flex-1">
              Keep them
            </button>
            <button type="button" onClick={goodbye} className="btn btn-lit flex-1">
              Goodbye
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

'use client'

import { Hand, MessageSquare, UserRoundPlus } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useOverlays } from '@/components/overlays'
import { isPrivate } from '@/components/ui/avatar'
import { useBonds, useSpirits, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { tasteStore } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { tasteScore } from '@/lib/taste'
import { PLACES, townTime, whereIs } from '@/lib/town'

/** Everybody at once, for screens with room for it. A phone goes through them one at a time. */
export function Browse() {
  const spirits = useSpirits()
  const bonds = useBonds()
  const taste = tasteStore.use()
  const spark = useSpark()
  const { plans } = useTown()
  const { open } = useOverlays()
  const now = useNow()
  const time = now ? townTime(new Date(now)) : null
  const people = spirits.toSorted((a, b) => Number(bonds.has(a.slug)) - Number(bonds.has(b.slug)) || tasteScore(b, taste) - tasteScore(a, taste))

  return (
    <div className="scroll-area hidden h-full lg:block">
      <div className="mx-auto max-w-6xl px-8 py-8">
        <header className="flex items-end justify-between gap-6">
          <div>
            <h1 className="text-2xl font-bold">People</h1>
            <p className="mt-1 text-muted">Everyone who lives in town, and what they are doing right now.</p>
          </div>
          <button type="button" onClick={() => open({ kind: 'maker' })} className="btn btn-quiet">
            <UserRoundPlus aria-hidden className="size-5" /> Add someone
          </button>
        </header>
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
          {people.map((spirit) => {
            const doing = time && whereIs(spirit, time, plans)
            return (
              <li key={spirit.slug} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
                <span className="relative block aspect-[4/3]">
                  <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="280px" className="object-cover object-[50%_22%]" />
                </span>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="text-lg font-bold">
                    {spirit.name} <span className="font-normal text-muted">{spirit.age}</span>
                  </h2>
                  <p className="mt-0.5 leading-snug">{spirit.tagline}</p>
                  <p className="mt-2 mb-4 text-sm leading-snug text-muted">{doing ? `${PLACES[doing.place].name}: ${doing.doing}` : ' '}</p>
                  {bonds.has(spirit.slug) ? (
                    <Link href={`/inbox/${spirit.slug}`} className="btn btn-quiet mt-auto">
                      <MessageSquare aria-hidden className="size-4" /> Open chat
                    </Link>
                  ) : (
                    <button type="button" onClick={() => void spark(spirit.slug)} aria-label={`Say hi to ${spirit.name}`} className="btn btn-lit mt-auto">
                      <Hand aria-hidden className="size-4" /> Say hi
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { isPrivate } from '@/components/ui/avatar'
import { useSpirits } from '@/lib/client/data'
import { LEVELS } from '@/lib/friendship'
import type { InboxRow } from '@/lib/types'

/** Everyone you know, in frames. Whoever is closest comes first. */
export function Friends({ rows }: { rows?: InboxRow[] }) {
  const spirits = useSpirits()
  const known = (rows ?? [])
    .toSorted((a, b) => b.level - a.level)
    .flatMap((row) => {
      const spirit = spirits.find(({ slug }) => slug === row.slug)
      return spirit ? [{ row, spirit }] : []
    })
  return (
    <section aria-labelledby="friends-title">
      <h2 id="friends-title" className="signboard mx-5 w-fit px-3.5 py-1 text-[0.9375rem] font-bold lg:mx-8">
        People you know
      </h2>
      {rows && !known.length ? (
        <Link href="/discover" className="btn btn-plain mx-5 mt-3 lg:mx-8">
          Meet somebody
        </Link>
      ) : (
        <ul className="scroll-area flex gap-3 overflow-x-auto px-5 pt-3 pb-2 lg:scroll-pr-[30rem] lg:pr-[30rem] lg:pl-8">
          {known.map(({ row, spirit }) => (
            <li key={spirit.slug} className="shrink-0">
              <Link href={`/inbox/${spirit.slug}`} aria-label={`${spirit.name}, ${LEVELS[row.level].name}`} className="framed block w-24 transition-transform hover:-translate-y-1">
                <span className="relative block aspect-square overflow-hidden">
                  <Image src={spirit.avatarUrl} unoptimized={isPrivate(spirit.avatarUrl)} alt="" fill sizes="96px" className="object-cover" />
                </span>
                <span className="mt-1 block truncate text-center text-sm leading-tight font-bold">{spirit.name}</span>
                <span className="mt-1 flex justify-center gap-1">
                  {LEVELS.map(({ name }, level) => (
                    <span key={name} className={`h-1.5 w-3.5 rounded-sm ${level <= row.level ? 'bg-[#b35c45]' : 'bg-[#dccfb2]'}`} />
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { StatusLine, StreakBadge } from '@/components/ui/status'
import { useInbox, useSpirit } from '@/lib/client/data'
import { shortAge, useNow } from '@/lib/client/time'
import { NIGHT_SPOTS } from '@/lib/after-dark'
import { LEVELS } from '@/lib/friendship'
import type { InboxRow } from '@/lib/types'

/** Everyone they have met, as people and not as a list of messages. */
export function Inbox() {
  const { rows, error, mutate } = useInbox()
  return (
    <div className="scroll-area pad-top h-full pb-24 lg:pb-8">
      <div className="mx-auto max-w-6xl px-4 lg:px-8 lg:pt-8">
        <h1 className="px-1 pb-4 text-3xl font-bold tracking-tight lg:pb-6 lg:text-5xl">Chats</h1>
        {rows ? (
          rows.length ? (
            <ul className={GRID}>
              {rows.map((row) => (
                <Portrait key={row.slug} row={row} />
              ))}
            </ul>
          ) : (
            <Empty />
          )
        ) : error ? (
          <div className="px-8 pt-16 text-center">
            <p className="text-muted">Your chats didn’t load.</p>
            <button type="button" onClick={() => mutate()} className="btn btn-quiet mt-4">
              Try again
            </button>
          </div>
        ) : (
          <ul aria-hidden className={`${GRID} animate-breathe`}>
            {[0, 1, 2].map((key) => (
              <li key={key} className="aspect-[3/4] rounded-2xl bg-raised" />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

const GRID = 'grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] lg:gap-5'

function Portrait({ row }: { row: InboxRow }) {
  const spirit = useSpirit(row.slug)
  const now = useNow()
  if (!spirit) return null
  const fresh = row.status.startsWith('new-')
  return (
    <li>
      <Link
        href={`/inbox/${row.slug}`}
        className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-raised shadow-xl"
        style={fresh ? { boxShadow: `0 0 0 2.5px ${spirit.accent}, 0 0 34px color-mix(in srgb, ${spirit.accent} 45%, transparent)` } : undefined}
      >
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="(max-width: 1023px) 50vw, 20rem" className="object-cover object-top transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent to-55%" />
        <span className="absolute top-3 right-3 rounded-full bg-black/50 px-2 empty:hidden">
          <StreakBadge streak={row.streak} />
        </span>
        <span className="absolute inset-x-0 bottom-0 p-3.5 lg:p-4">
          <span className="block truncate text-xl leading-tight font-bold lg:text-2xl">{spirit.name}</span>
          {row.night && <span className="block text-sm font-semibold text-[#ff9ecb]">On a date at {NIGHT_SPOTS[row.night].name}</span>}
          {!row.night && row.level > 0 && <span className="block text-sm text-white/75">{LEVELS[row.level].name}</span>}
          <span className="mt-1 block">
            <StatusLine status={row.status} age={now ? shortAge(row.at, now) : ''} />
          </span>
        </span>
      </Link>
    </li>
  )
}

/** The others, down the side of an open chat. On a desktop only. */
export function Faces() {
  const { rows } = useInbox()
  const pathname = usePathname()
  if (!rows || rows.length < 2) return null
  return (
    <nav aria-label="Other chats" className="scroll-area absolute top-0 bottom-24 left-0 hidden w-24 lg:block">
      <ul className="flex min-h-full flex-col items-center justify-center gap-4 py-6">
        {rows.map((row) => (
          <Face key={row.slug} row={row} active={pathname === `/inbox/${row.slug}`} />
        ))}
      </ul>
    </nav>
  )
}

function Face({ row, active }: { row: InboxRow; active: boolean }) {
  const spirit = useSpirit(row.slug)
  if (!spirit) return null
  const fresh = row.status.startsWith('new-')
  return (
    <li>
      <Link href={`/inbox/${row.slug}`} aria-current={active ? 'page' : undefined} className={`flex flex-col items-center gap-1 transition-opacity ${active ? '' : 'opacity-70 hover:opacity-100'}`}>
        <span className={`relative rounded-full border-2 p-0.5 ${active ? 'border-lit' : 'border-transparent'}`}>
          <Avatar spirit={spirit} size={48} />
          {fresh && !active && <span className="absolute top-0 right-0 size-3.5 rounded-full border-2 border-black bg-lit"><span className="sr-only">Unopened</span></span>}
        </span>
        <span className="text-xs font-semibold [text-shadow:0_1px_4px_black]">{spirit.name}</span>
      </Link>
    </li>
  )
}

function Empty() {
  return (
    <div className="flex flex-col items-center px-8 pt-[22vh] text-center">
      <p className="text-xl font-bold">Nobody to text yet</p>
      <Link href="/" className="btn btn-plain mt-6">
        Go into town
      </Link>
    </div>
  )
}

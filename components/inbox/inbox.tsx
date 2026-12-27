'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { HomelyCard, HomelyRoom, InTheRoom, Signboard } from '@/components/ui/homely'
import { Closeness, StatusLine, StreakBadge } from '@/components/ui/status'
import { useInbox, useSpirit } from '@/lib/client/data'
import { shortAge, useNow } from '@/lib/client/time'
import { NIGHT_SPOTS } from '@/lib/after-dark'
import { LEVELS } from '@/lib/friendship'
import type { InboxRow } from '@/lib/types'

/** How many have a table. Everybody else is on the card. */
const TABLES = 3
const isFresh = (row: InboxRow) => row.status.startsWith('new-')

/** The café. Whoever wrote to you is sitting at the front, with what they said. */
export function Inbox() {
  const { rows, error, mutate } = useInbox()
  const seated = rows?.toSorted((a, b) => Number(isFresh(b)) - Number(isFresh(a)))
  const others = seated?.slice(TABLES)
  const wrote = rows?.filter(isFresh).length ?? 0
  return (
    <HomelyRoom place="cafe" look="22% 50%">
      <InTheRoom>
        <Signboard title="Chats">{rows && rows.length > 0 && (wrote ? `${wrote} ${wrote === 1 ? 'person' : 'people'} waiting to hear from you` : 'Nothing new. Go first?')}</Signboard>
        {seated ? (
          <ul aria-label="At the front" className="scroll-area flex items-end gap-5 overflow-x-auto px-5 pt-8 pb-3 empty:hidden max-lg:snap-x max-lg:scroll-px-5 lg:mr-[28.5rem] lg:gap-6 lg:px-8">
            {seated.slice(0, TABLES).map((row, index) => (
              <Seated key={row.slug} row={row} tilt={[-1.6, 1.2, -0.8][index]} />
            ))}
          </ul>
        ) : error ? (
          <div className="slip mx-5 w-fit rounded-md px-5 py-4 lg:mx-8">
            <p>Your chats didn’t load.</p>
            <button type="button" onClick={() => mutate()} className="btn btn-quiet mt-3">
              Try again
            </button>
          </div>
        ) : (
          <div aria-hidden className="snapshot mx-5 aspect-[3/4] w-52 animate-breathe lg:mx-8" />
        )}
      </InTheRoom>

      {others && (
        <HomelyCard small={others.length === 0}>
          {others.length > 0 ? (
            <>
              <h2 className="px-5 pt-5 pb-2 text-2xl font-extrabold tracking-tight lg:px-6">Everyone else</h2>
              <ul className="scroll-area space-y-2.5 px-5 pt-1 pb-6 lg:min-h-0 lg:flex-1 lg:px-6">
                {others.map((row) => (
                  <Other key={row.slug} row={row} />
                ))}
              </ul>
            </>
          ) : (
            <div className="flex flex-col items-start px-5 py-6 lg:px-6">
              <h2 className="text-2xl font-extrabold tracking-tight">{rows?.length ? 'There’s room for more' : 'Nobody to text yet'}</h2>
              <p className="mt-1.5 text-muted">{rows?.length ? 'You haven’t met everybody in town.' : 'Say hi to somebody, and they’ll be sitting here next time.'}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/discover" className="btn btn-plain">
                  Meet somebody
                </Link>
                <Link href="/" className="btn btn-quiet">
                  Go into town
                </Link>
              </div>
            </div>
          )}
        </HomelyCard>
      )}
    </HomelyRoom>
  )
}

/** Where they stand with you. */
const Standing = ({ row }: { row: InboxRow }) =>
  row.night ? <span className="block truncate text-sm font-semibold text-[#8d3f52]">After Dark, {NIGHT_SPOTS[row.night].name}</span> : <span className="flex items-center gap-2 text-sm text-muted"><Closeness level={row.level} /> {LEVELS[row.level].name}</span>

function Seated({ row, tilt }: { row: InboxRow; tilt: number }) {
  const spirit = useSpirit(row.slug)
  const now = useNow()
  if (!spirit) return null
  return (
    <li className="w-56 shrink-0 max-lg:snap-start lg:w-auto lg:max-w-64 lg:min-w-52 lg:flex-1">
      <Link href={`/inbox/${row.slug}`} className="group relative block transition-transform hover:-translate-y-1.5" style={{ rotate: `${tilt}deg` }}>
        {row.preview && (
          <span className="paper relative z-10 mx-3 -mb-6 block px-3.5 pt-1 pb-1.5 text-[1.375rem] leading-7 shadow-[0_4px_0_rgb(60_40_20/0.22)]">
            <span className="line-clamp-3">{row.preview}</span>
          </span>
        )}
        <span className="snapshot block">
          <span className="relative block aspect-[4/5] overflow-hidden bg-[#d9ceb3] lg:max-h-[42vh] lg:w-full">
            <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="16rem" className="object-cover object-top" />
          </span>
          <span className="mt-2 block truncate font-hand text-3xl leading-none font-bold">{spirit.name}</span>
          <span className="mt-1.5 block">
            <Standing row={row} />
          </span>
          <span className="mt-1 flex items-center justify-between gap-2">
            <StatusLine status={row.status} age={now ? shortAge(row.at, now) : ''} />
            <StreakBadge streak={row.streak} />
          </span>
        </span>
      </Link>
    </li>
  )
}

function Other({ row }: { row: InboxRow }) {
  const spirit = useSpirit(row.slug)
  const now = useNow()
  if (!spirit) return null
  return (
    <li>
      <Link href={`/inbox/${row.slug}`} className="flex items-center gap-3.5 rounded-2xl bg-card p-2.5 pr-4 shadow-[0_3px_0_#cfc3a5] transition-transform hover:-translate-y-0.5">
        <Avatar spirit={spirit} size={60} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg leading-tight font-bold">{spirit.name}</span>
          <Standing row={row} />
          <StatusLine status={row.status} age={now ? shortAge(row.at, now) : ''} />
        </span>
        <StreakBadge streak={row.streak} />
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
  const fresh = isFresh(row)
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

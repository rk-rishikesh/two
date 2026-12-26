'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Avatar } from '@/components/ui/avatar'
import { StatusLine, StreakBadge } from '@/components/ui/status'
import { useInbox, useSpirit } from '@/lib/client/data'
import { shortAge, useNow } from '@/lib/client/time'
import { LEVELS } from '@/lib/friendship'
import type { InboxRow } from '@/lib/types'

export function Inbox() {
  const { rows, error, mutate } = useInbox()
  return (
    <div className="scroll-area pad-top h-full pb-24">
      <h1 className="px-5 pb-3 text-2xl font-bold">Chats</h1>
      {rows ? (
        rows.length ? (
          <ul>
            {rows.map((row) => (
              <Row key={row.slug} row={row} />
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
        <Skeleton />
      )}
    </div>
  )
}

function Row({ row }: { row: InboxRow }) {
  const spirit = useSpirit(row.slug)
  const now = useNow()
  const pathname = usePathname()
  if (!spirit) return null
  const active = pathname === `/inbox/${row.slug}`
  const age = now ? shortAge(row.at, now) : ''
  const fresh = row.status.startsWith('new-')
  const body = (
    <>
      <Avatar spirit={spirit} size={52} ring={fresh ? spirit.accentAlt : undefined} />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[1.0625rem] font-semibold">
          {spirit.name}
          {row.level > 0 && <span className="ml-2 text-sm font-medium text-muted">{LEVELS[row.level].name}</span>}
        </span>
        <StatusLine status={row.status} age={age} />
      </span>
      <StreakBadge streak={row.streak} />
    </>
  )
  const shared = 'flex min-w-0 flex-1 items-center gap-3.5 py-2.5 pl-5 lg:pl-3'

  return (
    <li className={`flex items-center gap-3 pr-3 transition-colors hover:bg-white/[0.04] lg:mx-2 lg:rounded-lg ${active ? 'lg:bg-white/[0.08]' : ''}`}>
      <Link href={`/inbox/${row.slug}`} aria-current={active ? 'page' : undefined} className={shared}>
        {body}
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

function Skeleton() {
  return (
    <ul aria-hidden className="animate-breathe">
      {[0, 1, 2].map((key) => (
        <li key={key} className="flex items-center gap-3.5 px-5 py-2.5">
          <span className="size-[52px] rounded-full bg-raised" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-28 rounded bg-raised" />
            <span className="block h-3 w-20 rounded bg-raised" />
          </span>
        </li>
      ))}
    </ul>
  )
}

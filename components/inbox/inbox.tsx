'use client'

import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { useWhereabouts } from '@/components/thread/setting'
import { Avatar } from '@/components/ui/avatar'
import { Backdrop, Foot, GOLD, OUTLINED, SideButton } from '@/components/ui/cinema'
import { StatusLine, StreakBadge } from '@/components/ui/status'
import { NIGHT_SPOTS } from '@/lib/after-dark'
import { useEveryone, useInbox, useSpirit } from '@/lib/client/data'
import { shortAge, useNow } from '@/lib/client/time'
import { LEVELS } from '@/lib/friendship'
import { PLACES } from '@/lib/town'
import type { InboxRow, PublicSpirit } from '@/lib/types'

const isFresh = (row: InboxRow) => row.status.startsWith('new-')

/** Whoever you are about to talk to, as large as the window, and the others down the side. Those who wrote come first. */
export function Inbox() {
  const { rows, error, mutate } = useInbox()
  const everyone = useEveryone()
  const [picked, setPicked] = useState<string | null>(null)
  const people = (rows ?? [])
    .toSorted((a, b) => Number(isFresh(b)) - Number(isFresh(a)))
    .flatMap((row) => {
      const spirit = everyone.find(({ slug }) => slug === row.slug)
      return spirit ? [{ row, spirit }] : []
    })
  const shown = people.find(({ row }) => row.slug === picked) ?? people[0]

  return (
    <div className="absolute inset-0 overflow-clip bg-black text-white">
      <h1 className="sr-only">Chats</h1>
      {shown ? (
        <>
          <AnimatePresence initial={false}>
            <Backdrop key={shown.row.slug} src={shown.spirit.teaserUrl} person />
          </AnimatePresence>
          <nav aria-label="Your chats" className="scroll-area pad-top absolute inset-x-0 top-0 overflow-x-auto lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:overflow-x-hidden lg:pt-0">
            <ul className="flex w-max gap-3 px-4 pb-2 lg:min-h-full lg:w-60 lg:flex-col lg:justify-center lg:gap-5 lg:py-8 lg:pr-2 lg:pl-8">
              {people.map(({ row, spirit }) => (
                <li key={row.slug}>
                  <SideButton
                    aria-pressed={row === shown.row}
                    on={row === shown.row}
                    onClick={() => setPicked(row.slug)}
                    name={spirit.name}
                    line={isFresh(row) ? <span className="font-bold text-lit">Wrote to you</span> : row.night ? 'After Dark' : LEVELS[row.level].name}
                    picture={
                      <span className="relative block">
                        <Avatar spirit={spirit} size={50} />
                        {isFresh(row) && <span aria-hidden className="absolute top-0 right-0 size-3.5 rounded-full border-2 border-black bg-lit" />}
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          </nav>
          <Waiting key={shown.row.slug} {...shown} />
        </>
      ) : (
        <>
          <Backdrop src="/media/places/cafe.webp" />
          <Foot>
            {rows?.length === 0 ? (
              <>
                <h2 className="text-[2.6rem] leading-[1.05] font-bold tracking-tight lg:text-7xl">Nobody to text yet</h2>
                <p className="mt-5 text-lg text-balance lg:text-2xl">Say hi to somebody, and they’ll be here next time.</p>
                <div className="mt-7 flex flex-wrap justify-center gap-2.5">
                  <Link href="/discover" className={GOLD}>Meet somebody</Link>
                  <Link href="/" className={OUTLINED}>Go into town</Link>
                </div>
              </>
            ) : error && !rows ? (
              <>
                <h2 className="text-3xl font-bold lg:text-5xl">Your chats didn’t load.</h2>
                <button type="button" onClick={() => mutate()} className={`${GOLD} mt-7`}>Try again</button>
              </>
            ) : null}
          </Foot>
        </>
      )}
    </div>
  )
}

/** What they said last, or what they are doing while you say nothing. */
function Waiting({ row, spirit }: { row: InboxRow; spirit: PublicSpirit }) {
  const { open } = useOverlays()
  const now = useNow()
  const here = useWhereabouts(spirit)
  const line = row.preview ?? (row.night ? `${spirit.name} is at ${NIGHT_SPOTS[row.night].name}` : here ? `${PLACES[here.place].name}, ${here.doing}` : '')
  return (
    <Foot>
      <motion.section aria-label={spirit.name} className="flex w-full flex-col items-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="flex flex-wrap items-center justify-center gap-x-3">
          <h2 className="font-semibold text-lit">{spirit.name}, {row.night ? 'After Dark' : LEVELS[row.level].name.toLowerCase()}</h2>
          <StatusLine status={row.status} age={now ? shortAge(row.at, now) : ''} />
          <StreakBadge streak={row.streak} />
        </div>
        <p className="mt-2 line-clamp-4 text-xl leading-snug font-semibold text-balance break-words lg:text-3xl">{line}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Link href={`/inbox/${row.slug}`} aria-label={`Open chat with ${spirit.name}`} className={GOLD}>{isFresh(row) ? 'Answer' : 'Open chat'}</Link>
          {!row.night && <button type="button" onClick={() => open({ kind: 'table', seat: { with: row.slug } })} className={OUTLINED}>Meet up</button>}
        </div>
      </motion.section>
    </Foot>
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

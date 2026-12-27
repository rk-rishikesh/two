'use client'

import { Map, MessageSquare, Radio, UserRound, UsersRound } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useInbox, useTown } from '@/lib/client/data'
import { readStore } from '@/lib/client/stores'

const TABS = [
  { href: '/', label: 'Town', icon: Map },
  { href: '/murmur', label: 'Murmur', icon: Radio },
  { href: '/discover', label: 'People', icon: UsersRound },
  { href: '/inbox', label: 'Chats', icon: MessageSquare },
  { href: '/vault', label: 'Profile', icon: UserRound },
] as const

/** A scene has the whole window. On a desktop everything else stays above the dock. */
export function Room({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  // The town, Murmur, someone to meet, the night quarter, your own room and a chat: pictures as large as the window.
  const isScene = pathname === '/' || pathname === '/murmur' || pathname === '/discover' || pathname === '/after-dark' || pathname === '/vault' || pathname.startsWith('/inbox/')
  return (
    <>
      {!isScene && <RoomBehind place={pathname === '/inbox' ? 'cafe' : 'home'} />}
      <main className={`absolute inset-0 ${isScene ? '' : 'lg:bottom-22'}`}>{children}</main>
    </>
  )
}

/** Somewhere in town to be, behind whatever is not a scene of its own. */
export const RoomBehind = ({ place }: { place: 'cafe' | 'home' }) => (
  <div aria-hidden className="absolute inset-0 overflow-hidden">
    <Image src={`/media/places/${place}.webp`} alt="" fill loading="eager" sizes="(max-width: 1023px) 180vh, 100vw" className="scale-105 object-cover blur-[5px] brightness-[0.34]" />
  </div>
)

/** A bar along the bottom of a phone. On anything wider it floats. */
export function Dock() {
  const pathname = usePathname()
  const { rows } = useInbox()
  const waiting = rows?.filter((row) => row.status.startsWith('new-')).length ?? 0
  const news = useTown().town?.news
  const read = readStore.use()
  const answered = Boolean(news && news.answers > read.answers)
  const fresh = Boolean(news && news.posts > read.posts) && !pathname.startsWith('/murmur')
  // On a phone a conversation has the screen to itself.
  const isChatting = pathname.startsWith('/inbox/')

  return (
    <nav
      aria-label="Main"
      className={`${isChatting ? 'hidden lg:flex' : 'flex'} absolute inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] lg:inset-x-auto lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 lg:rounded-full lg:border lg:bg-ink/80 lg:p-1.5 lg:shadow-2xl lg:backdrop-blur-xl`}
    >
      <ul className="grid h-16 flex-1 grid-cols-5 lg:flex lg:h-auto lg:gap-1">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors lg:h-11 lg:flex-row lg:gap-2.5 lg:rounded-full lg:px-5 lg:text-[0.9375rem] lg:hover:bg-white/[0.06] ${active ? 'text-lit lg:bg-lit/12' : 'text-muted'}`}
              >
                <Icon aria-hidden className="size-6 lg:size-5" />
                {label}
              </Link>
              {label === 'Murmur' && (answered || fresh) && (
                <span className={`pointer-events-none absolute top-2 left-1/2 ml-2 size-2.5 rounded-full ring-2 ring-ink lg:top-1.5 lg:right-3 lg:left-auto ${answered ? 'bg-snap' : 'bg-lit'}`}>
                  <span className="sr-only">{answered ? 'Somebody answered you' : 'New posts'}</span>
                </span>
              )}
              {label === 'Chats' && waiting > 0 && (
                <span className="pointer-events-none absolute top-1.5 left-1/2 ml-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lit px-1 text-xs font-bold text-ink lg:-top-1 lg:right-1 lg:left-auto">
                  <span className="sr-only">Unopened: </span>
                  {waiting}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

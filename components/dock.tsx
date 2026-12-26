'use client'

import { Map, MessageSquare, UserRound, UsersRound } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useInbox } from '@/lib/client/data'

const TABS = [
  { href: '/', label: 'Town', icon: Map },
  { href: '/discover', label: 'People', icon: UsersRound },
  { href: '/inbox', label: 'Chats', icon: MessageSquare },
  { href: '/vault', label: 'Profile', icon: UserRound },
] as const

/** Along the bottom on a phone, down the side on anything wider. */
export function Dock() {
  const pathname = usePathname()
  const { rows } = useInbox()
  const waiting = rows?.filter((row) => row.status.startsWith('new-')).length ?? 0
  // On a phone a conversation has the screen to itself.
  const isChatting = pathname.startsWith('/inbox/')

  return (
    <nav
      aria-label="Main"
      className={`${isChatting ? 'hidden lg:flex' : 'flex'} absolute inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:right-auto lg:w-56 lg:flex-col lg:border-t-0 lg:border-r lg:bg-card lg:p-3`}
    >
      <p className="hidden px-3 pt-3 pb-6 text-lg font-bold lg:block">Spirits.world</p>
      <ul className="grid h-16 flex-1 grid-cols-4 lg:flex lg:h-auto lg:flex-col lg:gap-1">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-[0.9375rem] lg:hover:bg-white/[0.06] ${active ? 'text-lit lg:bg-lit/12' : 'text-muted'}`}
              >
                <Icon aria-hidden className="size-6 lg:size-5" />
                {label}
              </Link>
              {label === 'Chats' && waiting > 0 && (
                <span className="pointer-events-none absolute top-1.5 left-1/2 ml-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lit px-1 text-xs font-bold text-ink lg:top-3 lg:right-3 lg:left-auto">
                  <span className="sr-only">Unopened: </span>
                  {waiting}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="hidden px-3 pb-2 text-xs leading-relaxed text-muted lg:block">Everyone here is an AI character. Some parts are 18+.</p>
    </nav>
  )
}

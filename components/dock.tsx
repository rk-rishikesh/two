'use client'

import { GalleryVerticalEnd, Map, MessageSquare, Vault } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useInbox } from '@/lib/client/data'

const TABS = [
  { href: '/', label: 'Town', icon: Map, color: '#ffb53d' },
  { href: '/discover', label: 'Discover', icon: GalleryVerticalEnd, color: '#ff2e63' },
  { href: '/inbox', label: 'Chat', icon: MessageSquare, color: '#35a9ff' },
  { href: '/vault', label: 'Vault', icon: Vault, color: '#a868ff' },
] as const

export function Dock() {
  const pathname = usePathname()
  const { rows } = useInbox()
  const waiting = rows?.filter((row) => row.status.startsWith('new-')).length ?? 0

  return (
    <nav
      aria-label="Main"
      className="absolute inset-x-0 bottom-0 z-30 border-t border-line bg-ink/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150"
    >
      <ul className="grid h-16 grid-cols-4">
        {TABS.map(({ href, label, icon: Icon, color }) => {
          const active = pathname === href
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                style={active ? { color } : undefined}
                className="flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted transition-colors"
              >
                <Icon aria-hidden className="size-6" strokeWidth={active ? 2.4 : 1.9} />
                {label}
              </Link>
              {label === 'Chat' && waiting > 0 && (
                <span className="pointer-events-none absolute top-1.5 left-1/2 ml-1.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-snap px-1 text-[0.6875rem] font-bold text-white">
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

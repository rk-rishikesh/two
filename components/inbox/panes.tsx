'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { Inbox } from '@/components/inbox/inbox'

/** The list and the chat side by side. A phone has room for one of them at a time. */
export function ChatPanes({ children }: { children: ReactNode }) {
  const isChatting = usePathname().startsWith('/inbox/')
  return (
    <div className="flex h-full">
      <div className={`${isChatting ? 'hidden lg:block' : 'w-full'} h-full shrink-0 border-line lg:w-80 lg:border-r`}>
        <Inbox />
      </div>
      <section aria-label="Conversation" className={`${isChatting ? '' : 'hidden lg:block'} relative h-full min-w-0 flex-1`}>
        {children}
      </section>
    </div>
  )
}

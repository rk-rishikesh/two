'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { Faces, Inbox } from '@/components/inbox/inbox'

/** Everyone they know, or one of them. A desktop has room for the others' faces beside that one. */
export function ChatPanes({ children }: { children: ReactNode }) {
  if (!usePathname().startsWith('/inbox/')) return <Inbox />
  return (
    <section aria-label="Conversation" className="relative h-full">
      {children}
      <Faces />
    </section>
  )
}

import { MessageSquare } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Chats' }

/** The list is in the layout. This is the empty half next to it. */
export default function InboxPage() {
  return (
    <div className="grid h-full place-items-center text-center text-muted">
      <p>
        <MessageSquare aria-hidden className="mx-auto mb-3 size-8" />
        Pick a chat to open it here.
      </p>
    </div>
  )
}

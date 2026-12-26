import type { Metadata } from 'next'
import { Inbox } from '@/components/inbox/inbox'

export const metadata: Metadata = { title: 'Chat' }

export default function InboxPage() {
  return <Inbox />
}

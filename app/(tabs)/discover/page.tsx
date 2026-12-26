import type { Metadata } from 'next'
import { Deck } from '@/components/discover/deck'

export const metadata: Metadata = { title: 'Discover' }

export default function DiscoverPage() {
  return <Deck />
}

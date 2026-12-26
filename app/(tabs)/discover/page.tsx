import type { Metadata } from 'next'
import { Browse } from '@/components/discover/browse'
import { Deck } from '@/components/discover/deck'

export const metadata: Metadata = { title: 'People' }

export default function DiscoverPage() {
  return (
    <>
      <Deck />
      <Browse />
    </>
  )
}

import type { Metadata } from 'next'
import { Murmur } from '@/components/murmur/murmur'

export const metadata: Metadata = { title: 'Murmur' }

export default function MurmurPage() {
  return <Murmur />
}

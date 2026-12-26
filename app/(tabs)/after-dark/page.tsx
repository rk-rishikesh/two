import type { Metadata } from 'next'
import { AfterDark } from '@/components/night/after-dark'

export const metadata: Metadata = { title: 'After Dark', robots: { index: false } }

export default function AfterDarkPage() {
  return <AfterDark />
}

import type { Metadata, Viewport } from 'next'
import { Big_Shoulders, Big_Shoulders_Inline, Figtree } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import { getSpirits } from '@/lib/spirits'
import { AGE_KEY, BONDS_KEY, TASTE_KEY } from '@/lib/storage-keys'
import './globals.css'

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' })
// Next has no metrics for these two, so it cannot build a size-matched fallback.
const shoulders = Big_Shoulders({ subsets: ['latin'], variable: '--font-shoulders', adjustFontFallback: false })
const inline = Big_Shoulders_Inline({ subsets: ['latin'], variable: '--font-shoulders-inline', adjustFontFallback: false })

export const metadata: Metadata = {
  title: { default: 'Spirits.world', template: '%s · Spirits.world' },
  description: 'A small town of AI characters: friends, card readers and one small mystery a week. 18+ only.',
  applicationName: 'Spirits.world',
  appleWebApp: { capable: true, title: 'Spirits.world', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  // Lets parental controls recognise the site. https://www.rtalabel.org
  other: { rating: 'RTA-5042-1996-1400-1577-RTA' },
}

export const viewport: Viewport = {
  themeColor: '#0a0a0c',
  colorScheme: 'dark',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

/** Runs before the first paint, so a returning visitor never sees the gate or a card they already matched. */
const beforePaint = `try{var d=document.documentElement.dataset;if(localStorage.getItem(${JSON.stringify(AGE_KEY)}))d.age='ok';if(localStorage.getItem(${JSON.stringify(BONDS_KEY)})||localStorage.getItem(${JSON.stringify(TASTE_KEY)}))d.returning=''}catch(e){}`

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const spirits = await getSpirits()
  return (
    <html lang="en" className={`${figtree.variable} ${shoulders.variable} ${inline.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: beforePaint }} />
      </head>
      <body>
        <AppShell spirits={spirits}>{children}</AppShell>
      </body>
    </html>
  )
}

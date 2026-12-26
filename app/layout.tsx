import type { Metadata, Viewport } from 'next'
import { Caveat, Figtree, Newsreader, Playfair_Display } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import { getSpirits } from '@/lib/spirits'
import { ENTERED_KEY, BONDS_KEY, TASTE_KEY } from '@/lib/storage-keys'
import './globals.css'

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' })
/** The notebook in The Weekly Case. */
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat', preload: false })

/** The town's newspaper: its headlines, and its columns. */
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair', preload: false })
const newsreader = Newsreader({ subsets: ['latin'], variable: '--font-newsreader', preload: false })

export const metadata: Metadata = {
  title: { default: 'Spirits.world', template: '%s · Spirits.world' },
  description: 'A small town of AI characters: friends, card readers and one small mystery a week. Some parts are 18+.',
  applicationName: 'Spirits.world',
  appleWebApp: { capable: true, title: 'Spirits.world', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  // Lets parental controls recognise the site. https://www.rtalabel.org
  other: { rating: 'RTA-5042-1996-1400-1577-RTA' },
}

export const viewport: Viewport = {
  themeColor: '#14120f',
  colorScheme: 'dark',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

/** Runs before the first paint, so a returning visitor never sees the welcome or a card they already matched. */
const beforePaint = `try{var d=document.documentElement.dataset;if(localStorage.getItem(${JSON.stringify(ENTERED_KEY)})&&localStorage.getItem(${JSON.stringify(TASTE_KEY)}))d.entered='';if(localStorage.getItem(${JSON.stringify(BONDS_KEY)})||localStorage.getItem(${JSON.stringify(TASTE_KEY)}))d.returning=''}catch(e){}`

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const spirits = await getSpirits()
  return (
    <html lang="en" className={`${figtree.variable} ${caveat.variable} ${playfair.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: beforePaint }} />
      </head>
      <body>
        <AppShell spirits={spirits}>{children}</AppShell>
      </body>
    </html>
  )
}

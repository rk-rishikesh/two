'use client'

import { ChevronLeft, CircleDot, Heart, Martini, Moon, Spade, Waves, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { usePurse } from '@/components/night/purse'
import { isPrivate } from '@/components/ui/avatar'
import { NIGHT_SPOT_IDS, NIGHT_SPOTS, nightPicture, type NightSpotId } from '@/lib/after-dark'
import { confirmAdult } from '@/lib/client/age'
import { ApiFailure, post, startSession } from '@/lib/client/api'
import { INBOX, NIGHT, threadKey, useInbox, useNight, useSpirits } from '@/lib/client/data'
import { adultStore, rememberBonds, bondsStore } from '@/lib/client/stores'
import type { PublicSpirit } from '@/lib/types'

const ICONS: Record<NightSpotId, LucideIcon> = { bar: Martini, rooftop: Moon, pier: Waves, casino: Spade }

/** The night quarter. Nobody sees more of it than the street before they said they are an adult. */
export function AfterDark() {
  const isAdult = adultStore.use() === 'yes'
  return (
    <div className="absolute inset-0 overflow-clip bg-black" data-testid="after-dark">
      {isAdult ? <Quarter /> : <Door />}
      <Link href="/" aria-label="Back to town" className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 z-20 flex min-h-11 items-center gap-1 rounded-full bg-black/50 pr-4 pl-2 text-sm font-semibold backdrop-blur-md lg:top-5 lg:left-5">
        <ChevronLeft aria-hidden className="size-6" /> Town
      </Link>
    </div>
  )
}

function Door() {
  return (
    <>
      <Image src={nightPicture('street')} alt="" fill loading="eager" sizes="100vw" className="camera-in object-cover" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/45 via-45% to-transparent" />
      <motion.div className="absolute inset-x-6 bottom-28 [text-shadow:0_2px_16px_rgb(0_0_0/0.8)] lg:inset-x-auto lg:bottom-32 lg:left-[7vw] lg:w-[36rem]" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <h1 className="neon text-6xl leading-[0.95] font-bold tracking-tight lg:text-8xl">After Dark</h1>
        <p className="mt-4 text-lg leading-snug text-balance lg:text-2xl">The streets behind the harbour, where it’s always night. Go on a date, or try your luck at the Lucky Moth.</p>
        <button type="button" onClick={() => void confirmAdult(startSession)} className="btn btn-neon mt-6 min-h-13 rounded-full px-8 text-lg">
          Come in, I’m 18 or over
        </button>
        <p className="mt-4 text-sm text-white/75">Flirting, dates and a kiss. Nothing explicit, and no pictures.</p>
      </motion.div>
    </>
  )
}

function Quarter() {
  const [spot, setSpot] = useState<NightSpotId>('bar')
  const { data, error, mutate } = useNight(true)
  const spirits = useSpirits()
  const { rows } = useInbox()
  const out = data?.out.flatMap(({ slug, spot }) => {
    const spirit = spirits.find((one) => one.slug === slug)
    // Somebody they are on a date with is where they left them.
    return spirit ? [{ spirit, spot: rows?.find((row) => row.slug === slug)?.night ?? spot }] : []
  })
  const here = out?.filter((one) => one.spot === spot).map(({ spirit }) => spirit)
  const { name, line } = NIGHT_SPOTS[spot]

  return (
    <>
      <AnimatePresence initial={false}>
        <motion.div key={spot} aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
          <Image src={nightPicture(spot)} alt="" fill loading="eager" sizes="(max-width: 1023px) 180vh, 100vw" className="camera-in object-cover" />
        </motion.div>
      </AnimatePresence>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/55 via-45% to-black/20 lg:via-black/30 lg:via-40%" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/20 via-45% to-transparent max-lg:hidden" />
      <h1 className="sr-only">After Dark</h1>

      <div className="absolute inset-x-0 top-0 bottom-16 flex flex-col justify-end pb-3 lg:bottom-24 lg:pb-4">
        <motion.section key={spot} aria-label={name} className="px-5 [text-shadow:0_2px_16px_rgb(0_0_0/0.8)] lg:px-[7vw]" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4 }}>
          <h2 className="neon text-5xl leading-[0.95] font-bold tracking-tight lg:text-[clamp(3.5rem,10vh,6rem)]">{name}</h2>
          <p className="mt-3 max-w-xl text-lg leading-snug text-balance lg:text-xl">{line}</p>
          {spot === 'casino' && <Tables />}
          <ul aria-label={`Out tonight at ${name}`} className="scroll-area mt-5 -mx-5 flex gap-3 overflow-x-auto px-5 pb-1 lg:mx-0 lg:mt-6 lg:gap-4 lg:px-0">
            {here?.map((spirit) => <Guest key={spirit.slug} spirit={spirit} spot={spot} waiting={rows?.find((row) => row.slug === spirit.slug)?.night === spot} />)}
          </ul>
          {here?.length === 0 && <p className="mt-2 text-white/75">Nobody you’d like to meet is here tonight. Try next door.</p>}
          {error && !data && (
            <button type="button" onClick={() => void mutate()} className="btn btn-quiet mt-2">
              Nobody’s answering. Try again
            </button>
          )}
        </motion.section>

        <nav aria-label="Places in After Dark" className="mt-5 px-3 lg:mt-6 lg:px-[7vw]">
          <ul className="grid grid-cols-4 gap-2 lg:flex lg:gap-3">
            {NIGHT_SPOT_IDS.map((id) => {
              const Icon = ICONS[id]
              const count = out?.filter((one) => one.spot === id).length ?? 0
              return (
                <li key={id}>
                  <button type="button" aria-pressed={id === spot} onClick={() => setSpot(id)} className={`relative block h-20 w-full overflow-hidden rounded-xl border-2 text-left transition lg:h-24 lg:w-44 ${id === spot ? 'border-[#ff6fb5] shadow-[0_0_24px_rgb(255_80_160/0.55)]' : 'border-white/25 opacity-75 hover:opacity-100'}`}>
                    <Image src={nightPicture(id)} alt="" fill sizes="180px" className="object-cover" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/90 to-black/10" />
                    <span className="absolute inset-x-1.5 bottom-1.5 lg:inset-x-3 lg:bottom-2">
                      <Icon aria-hidden className="size-4 lg:size-5" />
                      <span className="mt-0.5 block text-[0.6875rem] leading-tight font-bold lg:text-sm">{NIGHT_SPOTS[id].name}</span>
                      <span className="sr-only">, {count} here</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </>
  )
}

function Tables() {
  const { open } = useOverlays()
  const { chips } = usePurse()
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2.5">
      <button type="button" onClick={() => open({ kind: 'casino', game: 'blackjack' })} className="btn btn-neon min-h-12 rounded-full px-6 lg:text-lg">
        <Spade aria-hidden className="size-5" /> Blackjack
      </button>
      <button type="button" onClick={() => open({ kind: 'casino', game: 'roulette' })} className="btn btn-neon min-h-12 rounded-full px-6 lg:text-lg">
        <CircleDot aria-hidden className="size-5" /> Roulette
      </button>
      <p className="text-sm text-white/80 max-lg:w-full lg:ml-2">You have {chips.toLocaleString('en')} play chips. Free every day, and worth nothing.</p>
    </div>
  )
}

/** Somebody who is out tonight, and an evening with them one tap away. */
function Guest({ spirit, spot, waiting = false }: { spirit: PublicSpirit; spot: NightSpotId; waiting?: boolean }) {
  const { slug, name } = spirit
  const router = useRouter()
  const { toast } = useOverlays()
  const { mutate } = useSWRConfig()
  const [going, setGoing] = useState(false)
  const join = async () => {
    setGoing(true)
    try {
      await post(NIGHT, { slug, spot })
      rememberBonds([...bondsStore.get(), slug])
      // Whatever this browser remembers is the daytime chat.
      await Promise.all([mutate(threadKey(slug), undefined, { revalidate: true }), mutate(INBOX)])
      router.push(`/inbox/${slug}`)
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    } finally {
      setGoing(false)
    }
  }
  return (
    <li className="shrink-0">
      <button type="button" disabled={going} onClick={join} aria-label={waiting ? `Go back to ${name}` : `Spend the evening with ${name}`} className="group relative block h-56 w-40 overflow-hidden rounded-2xl text-left shadow-2xl lg:h-[clamp(12rem,34vh,19rem)] lg:w-56">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="224px" className="object-cover object-top transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute inset-0 bg-[#3a1266]/30 mix-blend-multiply" />
        <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 via-45% to-transparent" />
        <span className="absolute inset-x-3 bottom-3 lg:inset-x-4 lg:bottom-4">
          <span className="block text-xl leading-tight font-bold lg:text-3xl">
            {name} <span className="text-sm font-medium text-white/75 lg:text-lg">{spirit.age}</span>
          </span>
          <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#ff9ecb]">
            <Heart aria-hidden className={`size-4 ${going ? 'animate-pulse' : ''}`} fill={waiting ? 'currentColor' : 'none'} />
            {going ? 'Walking over…' : waiting ? 'Waiting for you' : 'Join them tonight'}
          </span>
        </span>
      </button>
    </li>
  )
}

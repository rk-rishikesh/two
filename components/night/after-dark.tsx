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
import { homeOf, NIGHT_SPOT_IDS, NIGHT_SPOTS, nightPicture, standing, type NightSpotId } from '@/lib/after-dark'
import { confirmAdult } from '@/lib/client/age'
import { ApiFailure, post, startSession } from '@/lib/client/api'
import { INBOX, useInbox, useNight } from '@/lib/client/data'
import { adultStore, bondsStore, rememberBonds } from '@/lib/client/stores'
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
        <p className="mt-4 text-lg leading-snug text-balance lg:text-2xl">Over the bridge, where it’s always night. Meet somebody new, or try your luck at the Lucky Moth.</p>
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
  const { data, error, mutate } = useNight()
  const { rows } = useInbox()
  const here = data?.people.filter((one) => homeOf(one) === spot)
  const { name, line } = NIGHT_SPOTS[spot]

  return (
    <div
      className="absolute inset-0"
      // The room and the people in it move a little apart, so that it has depth.
      onPointerMove={({ currentTarget: room, clientX, clientY, pointerType }) => {
        if (pointerType !== 'mouse') return
        room.style.setProperty('--look-x', String(clientX / room.clientWidth - 0.5))
        room.style.setProperty('--look-y', String(clientY / room.clientHeight - 0.5))
      }}
    >
      <AnimatePresence initial={false}>
        <motion.div key={spot} aria-hidden className="absolute inset-0" initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
          <div className="far absolute -inset-4">
            <Image src={nightPicture(spot)} alt="" fill loading="eager" sizes="(max-width: 1023px) 180vh, 100vw" className="object-cover" />
          </div>
        </motion.div>
      </AnimatePresence>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent via-45% to-transparent lg:bg-gradient-to-r lg:from-black/80 lg:via-black/20 lg:via-40%" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black via-black/80 via-45% to-transparent lg:h-[45vh]" />
      <h1 className="sr-only">After Dark</h1>

      <ul key={`${spot} people`} aria-label={`At ${name}`} className="company absolute inset-x-0 bottom-16 flex justify-center lg:right-[2vw] lg:bottom-0 lg:left-auto">
        {here?.map((spirit, index) => <Guest key={spirit.slug} spirit={spirit} index={index} known={rows?.some((row) => row.slug === spirit.slug)} />)}
      </ul>

      <div className="pointer-events-none absolute inset-x-5 top-[calc(env(safe-area-inset-top)+4.25rem)] [text-shadow:0_2px_16px_rgb(0_0_0/0.8)] lg:inset-x-auto lg:top-[15vh] lg:left-[6vw] lg:w-[min(27rem,32vw)] [&>*]:pointer-events-auto">
        <motion.section key={spot} aria-label={name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h2 className="neon neon-on text-5xl max-lg:[@media(max-height:700px)]:text-4xl leading-[0.95] font-bold tracking-tight lg:text-[clamp(3.5rem,min(12vh,7vw),7rem)]">{name}</h2>
          <p className={`mt-3 text-lg leading-snug text-balance lg:mt-5 lg:text-xl ${spot === 'casino' ? 'max-lg:[@media(max-height:700px)]:hidden' : ''}`}>{line}</p>
          {spot === 'casino' && <Tables />}
          {here?.length === 0 && <p className="mt-3 text-white/75">Nobody you’d like to meet is in here. Try next door.</p>}
          {error && !data && (
            <button type="button" onClick={() => void mutate()} className="btn btn-quiet mt-3">
              Nobody’s answering. Try again
            </button>
          )}
        </motion.section>
      </div>

      {/* The signs of the other places, down the street. The one that is lit is the title. */}
      <nav aria-label="Places in After Dark" className="absolute inset-x-0 bottom-16 z-10 lg:inset-x-auto lg:bottom-28 lg:left-[6vw]">
        <ul className="flex justify-between px-2 lg:flex-col lg:gap-1 lg:px-0">
          {NIGHT_SPOT_IDS.map((id) => {
            const Icon = ICONS[id]
            return (
              <li key={id} className={id === spot ? 'sr-only' : undefined}>
                <button type="button" aria-pressed={id === spot} onClick={() => setSpot(id)} className="neon-off flex min-h-12 items-center gap-1 px-1 text-xs min-[390px]:text-[0.8125rem] font-bold whitespace-nowrap lg:gap-3 lg:px-0 lg:text-2xl lg:tracking-tight">
                  <Icon aria-hidden className="size-4 lg:size-6" /> {NIGHT_SPOTS[id].name}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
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
      <p className="text-sm text-white/80 w-full">You have {chips.toLocaleString('en')} play chips. Free every day, and worth nothing.</p>
    </div>
  )
}

/** Somebody standing in the room, and an evening with them one tap away. */
function Guest({ spirit, index, known = false }: { spirit: PublicSpirit; index: number; /** They have met before. */ known?: boolean }) {
  const { slug, name } = spirit
  const router = useRouter()
  const { toast } = useOverlays()
  const { mutate } = useSWRConfig()
  const [going, setGoing] = useState(false)
  const join = async () => {
    if (known) return router.push(`/inbox/${slug}`)
    setGoing(true)
    try {
      await post('/api/matches', { slug })
      rememberBonds([...bondsStore.get(), slug])
      await mutate(INBOX)
      router.push(`/inbox/${slug}`)
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    } finally {
      setGoing(false)
    }
  }
  return (
    <motion.li
      className="shrink-0 not-first:-ml-[min(24vw,14.7vh)] lg:not-first:-ml-[9vh]"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, delay: 0.15 + index * 0.14, ease: 'easeOut' }}
    >
      <button type="button" disabled={going} onClick={join} aria-label={known ? `Go back to ${name}` : `Spend the evening with ${name}`} className="near group relative block aspect-[900/1180] w-[min(62vw,38vh)] text-left lg:w-[min(36vw,64vh)]">
        <Image src={standing(slug)} alt="" fill loading="eager" sizes="(max-width: 1023px) 66vw, 36vw" className="figure object-cover object-top" />
        <span className={`absolute bottom-14 z-[1] [text-shadow:0_2px_14px_black] lg:inset-x-[16%] lg:bottom-28 ${index ? 'max-lg:right-5 max-lg:text-right' : 'max-lg:left-5'}`}>
          <span className="block text-3xl leading-none font-bold tracking-tight lg:text-5xl">
            {name} <span className="text-base font-medium tracking-normal text-white/75 lg:text-xl">{spirit.age}</span>
          </span>
          <span className="mt-2 block text-lg leading-snug text-balance text-white/90 max-lg:hidden">{spirit.tagline}</span>
          <span className={`mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#ff9ecb] lg:mt-2 lg:text-base ${index ? 'max-lg:justify-end' : ''}`}>
            <Heart aria-hidden className={`size-4 lg:size-5 ${going ? 'animate-pulse' : ''}`} fill={known ? 'currentColor' : 'none'} />
            {going ? 'Walking over…' : known ? 'Waiting for you' : `Go over to ${name}`}
          </span>
        </span>
      </button>
    </motion.li>
  )
}

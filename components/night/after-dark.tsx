'use client'

import { ChevronLeft, CircleDot, Disc3, Heart, Martini, Moon, Spade, Waves, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { usePurse } from '@/components/night/purse'
import { homeOf, NIGHT_SPOT_IDS, NIGHT_SPOTS, nightPicture, standing, type NightSpotId } from '@/lib/after-dark'
import { confirmAdult } from '@/lib/client/age'
import { ApiFailure, post, startSession } from '@/lib/client/api'
import { INBOX, useInbox, useNight } from '@/lib/client/data'
import { adultStore, bondsStore, rememberBonds } from '@/lib/client/stores'
import type { PublicSpirit } from '@/lib/types'

const ICONS: Record<NightSpotId, LucideIcon> = { bar: Martini, club: Disc3, rooftop: Moon, pier: Waves, casino: Spade }

const COMPANY = 2

/** The night quarter. Nobody sees more of it than the street before they said they are an adult. */
export function AfterDark() {
  const isAdult = adultStore.use() === 'yes'
  return (
    <div className="absolute inset-0 overflow-clip bg-[#2c2238]" data-testid="after-dark">
      {isAdult ? <Quarter /> : <Door />}
      <Link href="/" aria-label="Back to town" className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 z-20 flex min-h-11 items-center gap-1 rounded-full bg-[#2c2238] pr-4 pl-2 text-sm font-semibold lg:top-5 lg:left-5">
        <ChevronLeft aria-hidden className="size-6" /> Town
      </Link>
    </div>
  )
}

function Door() {
  return (
    <>
      <Image src={nightPicture('street')} alt="" fill loading="eager" sizes="100vw" className="camera-in object-cover" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#2c2238] via-[#2c2238]/35 via-50% to-transparent" />
      <motion.div className="absolute inset-x-6 bottom-28 lg:inset-x-auto lg:bottom-32 lg:left-[7vw] lg:w-[36rem]" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <h1 className="sign text-6xl leading-[0.95] font-bold tracking-tight lg:text-8xl">After Dark</h1>
        <p className="mt-4 text-lg leading-snug text-balance lg:text-2xl">Over the bridge, where it’s always night. Meet somebody new, or try your luck at the Lucky Moth.</p>
        <button type="button" onClick={() => void confirmAdult(startSession)} className="btn btn-night mt-6 min-h-13 rounded-full px-8 text-lg">
          Come in, I’m 18 or over
        </button>
        <p className="mt-4 text-sm text-white/75">Flirting, dates and a kiss. Nothing explicit, and no pictures.</p>
      </motion.div>
    </>
  )
}

function Quarter() {
  const [spot, setSpot] = useState<NightSpotId>('bar')
  const [corner, setCorner] = useState(0)
  const { data, error, mutate } = useNight()
  const { rows } = useInbox()
  const everyone = data?.people.filter((one) => homeOf(one) === spot)
  // A room shows two people at a time. More than that, and they stand in corners of it.
  const corners = Array.from({ length: Math.ceil((everyone?.length ?? 0) / COMPANY) }, (_, at) => everyone!.slice(at * COMPANY, (at + 1) * COMPANY))
  const here = everyone && (corners[corner] ?? [])
  const go = (id: NightSpotId) => {
    setSpot(id)
    setCorner(0)
  }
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
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#2c2238]/85 via-transparent via-45% to-transparent lg:bg-gradient-to-r lg:from-[#2c2238]/80 lg:via-[#2c2238]/15 lg:via-40%" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-[#2c2238] via-[#2c2238]/85 via-45% to-transparent lg:h-[45vh]" />
      <h1 className="sr-only">After Dark</h1>

      <ul key={`${spot} ${corner} people`} aria-label={`At ${name}`} className="company absolute inset-x-0 bottom-16 flex justify-center lg:right-[2vw] lg:bottom-0 lg:left-auto">
        {here?.map((spirit, index) => <Guest key={spirit.slug} spirit={spirit} index={index} known={rows?.some((row) => row.slug === spirit.slug)} />)}
      </ul>

      <div className="pointer-events-none absolute inset-x-5 top-[calc(env(safe-area-inset-top)+4.25rem)] lg:inset-x-auto lg:top-[15vh] lg:left-[6vw] lg:w-[min(27rem,32vw)] [&>*]:pointer-events-auto">
        <motion.section key={spot} aria-label={name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h2 className="sign text-5xl max-lg:[@media(max-height:700px)]:text-4xl leading-[0.95] font-bold tracking-tight lg:text-[clamp(3.5rem,min(12vh,7vw),7rem)]">{name}</h2>
          <p className={`mt-3 text-lg leading-snug text-balance lg:mt-5 lg:text-xl ${spot === 'casino' ? 'max-lg:[@media(max-height:700px)]:hidden' : ''}`}>{line}</p>
          {spot === 'casino' && <Tables />}
          {corners.length > 1 && <Corners corners={corners} at={corner} onPick={setCorner} />}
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
                <button type="button" aria-pressed={id === spot} onClick={() => go(id)} className="sign-off flex min-h-12 items-center gap-1 px-1 text-xs min-[390px]:text-[0.8125rem] font-bold whitespace-nowrap lg:gap-3 lg:px-0 lg:text-2xl lg:tracking-tight">
                  <Icon aria-hidden className="size-4 lg:size-6" />
                  {/* Five full names are wider than a phone. */}
                  <span><span className="max-lg:sr-only">The </span>{NIGHT_SPOTS[id].name.replace(/^The /, '')}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}

/** Who else is in a room with more than two people in it. */
function Corners({ corners, at, onPick }: { corners: PublicSpirit[][]; at: number; onPick: (at: number) => void }) {
  return (
    <ul aria-label="Who’s here" className="mt-4 flex gap-4 lg:gap-5">
      {corners.map((people, index) => (
        <li key={people[0].slug}>
          <button type="button" aria-pressed={index === at} onClick={() => onPick(index)} className={`flex min-h-12 flex-col items-center gap-1 transition-opacity ${index === at ? '' : 'opacity-70 hover:opacity-100'}`}>
            <span className="flex -space-x-3">
              {people.map((one) => <span key={one.slug} className={`rounded-full border-2 ${index === at ? 'border-[#f0bcae]' : 'border-[#2c2238]'}`}><Avatar spirit={one} size={44} /></span>)}
            </span>
            <span className="text-sm font-bold whitespace-nowrap">{people.map(({ name }) => name).join(' and ')}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Tables() {
  const { open } = useOverlays()
  const { chips } = usePurse()
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2.5">
      <button type="button" onClick={() => open({ kind: 'casino', game: 'blackjack' })} className="btn btn-night min-h-12 rounded-full px-6 lg:text-lg">
        <Spade aria-hidden className="size-5" /> Blackjack
      </button>
      <button type="button" onClick={() => open({ kind: 'casino', game: 'roulette' })} className="btn btn-night min-h-12 rounded-full px-6 lg:text-lg">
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
        <span className={`absolute bottom-14 z-[1] lg:inset-x-[16%] lg:bottom-28 ${index ? 'max-lg:right-5 max-lg:text-right' : 'max-lg:left-5'}`}>
          <span className="block text-3xl leading-none font-bold tracking-tight lg:text-5xl">
            {name} <span className="text-base font-medium tracking-normal text-white/75 lg:text-xl">{spirit.age}</span>
          </span>
          <span className="mt-2 block text-lg leading-snug text-balance text-white/90 max-lg:hidden">{spirit.tagline}</span>
          <span className={`mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#f0bcae] lg:mt-2 lg:text-base ${index ? 'max-lg:justify-end' : ''}`}>
            <Heart aria-hidden className={`size-4 lg:size-5 ${going ? 'animate-pulse' : ''}`} fill={known ? 'currentColor' : 'none'} />
            {going ? 'Walking over…' : known ? 'Waiting for you' : `Go over to ${name}`}
          </span>
        </span>
      </button>
    </motion.li>
  )
}

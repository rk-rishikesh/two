'use client'

import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, Bus, BusFront, Clock, Cloud, CloudDrizzle, CloudFog, CloudRain, Coffee, CupSoda, Dumbbell, Minus, Moon, MoonStar, Play, Plus, Spade, SprayCan, Sprout, Store, Sun, Telescope, Trees, UserRoundPlus, Wind, X, type LucideIcon } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Chatter } from '@/components/town/chatter'
import { CaseCard, CaseMark, CaseZone } from '@/components/town/case-card'
import { ThinkingButton } from '@/components/town/thinking'
import { PaperButton, PaperCard, usePlansNow } from '@/components/town/paper-button'
import { NIGHT_ISLAND, SHEET } from '@/components/map/sheet'
import { Sky } from '@/components/map/sky'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { StatusLine, StreakBadge } from '@/components/ui/status'
import { useBonds, useInbox, useSpirit, useSpirits, useStories, useTown, useCase } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { tasteStore, useSeenStories } from '@/lib/client/stores'
import { shortAge, useNow } from '@/lib/client/time'
import { LEVELS } from '@/lib/friendship'
import { DISTRICTS } from '@/lib/districts'
import { ORIGINS } from '@/lib/origins'
import { tasteScore } from '@/lib/taste'
import { LAST_STOP, PLACE_IDS, PLACES, spoken, townTime, weatherIn, whereIs, type Doing, type PlaceId, type Weather } from '@/lib/town'
import type { CoupleDto, InboxRow, PublicSpirit, StoryFrame, TownSceneDto } from '@/lib/types'

const ICONS: Record<PlaceId, LucideIcon> = {
  shop: Store, plants: Sprout, clock: Clock, depot: Bus, kitchen: Coffee, park: Trees, dome: Telescope, library: BookOpen, cards: Spade, attic: Moon, cafe: CupSoda, gym: Dumbbell, bowl: SprayCan,
}
const SKY: Record<Weather, LucideIcon> = { clear: Sun, cloudy: Cloud, 'light rain': CloudDrizzle, 'heavy rain': CloudRain, fog: CloudFog, windy: Wind }
const at = ({ x, y }: { x: number; y: number }): CSSProperties => ({ left: `${(x / SHEET.width) * 100}%`, top: `${(y / SHEET.height) * 100}%` })
/** How far from a place a tap still means that place, as a share of the sheet's width. */
const NEAR = 0.052
/** How many pixels wide the whole town is on a phone, from all of it to one street. On a desktop: everything, a full window, and closer (see .town-sheet). */
const ZOOMS = [1294, 1840, 2588]
const START = 1
const PIP: Partial<Record<InboxRow['status'], string>> = {
  'new-cards': 'var(--color-deck)',
  'new-voice': 'var(--color-voice)',
  'new-chat': 'var(--color-chat)',
}

/** Home. The town is bigger than the screen, and scrolls like any page: by finger, wheel or mouse. */
export function SpiritMap({ children }: { children: ReactNode }) {
  const taste = tasteStore.use()
  const spirits = useSpirits()
  const overlays = useOverlays()
  const bonds = useBonds()
  const { rows } = useInbox()
  const { framesOf } = useStories()
  const { plans, scenes, couples } = useTown()
  const now = useNow()
  const time = now ? townTime(new Date(now)) : null
  const [picked, setPicked] = useState<string | null>(null)
  const [zoom, setZoom] = useState(START)
  const frame = useRef<HTMLDivElement>(null)
  /** What the middle of the screen is looking at, as a share of the sheet. */
  const middle = useRef({ x: 500 / SHEET.width, y: 485 / SHEET.height })
  const started = useRef(false)
  const drag = useMouseDrag(frame)
  const scene = useCase().data?.case?.place
  const spirit = spirits.find((item) => item.slug === picked)

  useLayoutEffect(() => {
    const view = frame.current
    if (!view) return
    // A desktop has room for the town and the island across the bridge.
    if (!started.current && view.clientWidth >= 1024) middle.current.x = 0.5
    started.current = true
    view.scrollLeft = middle.current.x * view.scrollWidth - view.clientWidth / 2
    view.scrollTop = middle.current.y * view.scrollHeight - view.clientHeight / 2
  }, [zoom])

  const lookAt = ({ x, y }: { x: number; y: number }) => {
    const view = frame.current
    view?.scrollTo({ left: (x / SHEET.width) * view.scrollWidth - view.clientWidth / 2, top: (y / SHEET.width) * view.scrollWidth - view.clientHeight * 0.4, behavior: 'smooth' })
  }
  const goTo = (slug: string) => {
    const person = spirits.find((item) => item.slug === slug)
    const place = time && person && whereIs(person, time, plans)?.place
    setPicked(slug)
    // The card covers the bottom, so the person goes above the middle.
    if (place) lookAt(PLACES[place])
  }

  const people = spirits.map((item) => ({ spirit: item, now: time && whereIs(item, time, plans) }))
  const known = people.toSorted((a, b) => Number(bonds.has(b.spirit.slug)) - Number(bonds.has(a.spirit.slug)) || tasteScore(b.spirit, taste) - tasteScore(a.spirit, taste))
  const mine = known.filter(({ spirit: { origin } }) => origin !== 'TOWN')
  const arrival = mine.find((person) => person.spirit.origin === 'ARRIVAL' && !bonds.has(person.spirit.slug) && person.now)
  // Somebody is waiting for them, which beats meeting anyone new.
  const { expected } = usePlansNow()
  const first = arrival ? undefined : taste && rows?.length === 0 && !bonds.size ? known.find((person) => person.now) : undefined
  const posts = spirits.flatMap((item) => framesOf(item).filter((frame) => frame.at)).sort((a, b) => a.at!.localeCompare(b.at!))
  // What is being said this hour, by people who are still there.
  const talking = scenes
    .filter((scene) => time && scene.day === time.day && scene.hour === time.hour && scene.who.every((slug) => people.some((person) => person.spirit.slug === slug && person.now?.place === scene.place)))
    // A chapter of something people are following goes first.
    .sort((a, b) => Number(Boolean(b.plot)) - Number(Boolean(a.plot)))
    .filter((scene, index, all) => all.findIndex(({ place }) => place === scene.place) === index)

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#22344f]">
      <h1 className="sr-only">Town</h1>
      <div
        ref={frame}
        data-testid="town-map"
        className="scroll-area absolute inset-0 isolate overflow-auto [container-type:size]"
        onScroll={({ currentTarget: view }) => {
          middle.current = { x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, y: (view.scrollTop + view.clientHeight / 2) / view.scrollHeight }
        }}
        {...drag}
      >
        <div
          data-part={time?.part}
          data-zoom={zoom}
          onClick={({ currentTarget, clientX, clientY }) => {
            if (picked) return setPicked(null)
            const sheet = currentTarget.getBoundingClientRect()
            const away = (id: PlaceId) => Math.hypot((PLACES[id].x / SHEET.width) * sheet.width - (clientX - sheet.left), (PLACES[id].y / SHEET.height) * sheet.height - (clientY - sheet.top))
            const nearest = PLACE_IDS.toSorted((a, b) => away(a) - away(b))[0]
            if (away(nearest) < sheet.width * NEAR) overlays.open({ kind: 'place', place: nearest })
          }}
          className="town town-sheet relative mb-40 lg:mb-0"
          style={{ '--zoom': `${ZOOMS[zoom]}px`, '--shape': SHEET.width / SHEET.height, aspectRatio: `${SHEET.width} / ${SHEET.height}` } as React.CSSProperties}
        >
          {children}
          {time && <Sky weather={weatherIn(time)} part={time.part} />}
          {scene && (
            <div style={at(PLACES[scene])} className="pointer-events-none absolute w-[11.8%] -translate-1/2">
              <CaseZone />
            </div>
          )}
          <NightIsland small={zoom === 0} />
          {PLACE_IDS.map((id) => (
            <PlaceMark
              key={id}
              id={id}
              busy={people.filter((person) => person.now?.place === id).length}
              posts={posts.filter((frame) => frame.place === PLACES[id].name)}
              small={zoom === 0}
              onOpen={() => overlays.open({ kind: 'place', place: id })}
            />
          ))}
          <p style={at(LAST_STOP)} className="pointer-events-none absolute z-[6] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
            <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-you text-white shadow-lg">
              <BusFront aria-hidden className="size-4" />
            </span>
            <span className="mt-1 rounded-md bg-you px-1.5 py-0.5 text-[0.6875rem] leading-none font-bold whitespace-nowrap text-ink">Your bus</span>
          </p>
          {scene && (
            <div style={at(PLACES[scene])} className={`absolute z-[6] ${PLACES[scene].y > 700 ? '-translate-x-[calc(100%+2.75rem)]' : 'mt-9 -translate-x-1/2'}`}>
              <CaseMark />
            </div>
          )}
          {zoom > 0 && talking.map((scene) => <Chatter key={scene.id} scene={scene} style={at(PLACES[scene.place])} onOpen={() => overlays.open({ kind: 'scene', id: scene.id })} />)}
          {PLACE_IDS.map((id) => {
            const here = people.filter((person) => person.now?.place === id)
            if (!here.length) return null
            return (
              <div key={id} className={`absolute flex -translate-x-1/2 -translate-y-full justify-center ${here.length > 1 ? '-space-x-2' : ''}`} style={at({ x: PLACES[id].x, y: PLACES[id].y - (zoom === 0 ? 16 : 13) })}>
                {here.map(({ spirit: item }) => (
                  <Pin
                    key={item.slug}
                    spirit={item}
                    bonded={bonds.has(item.slug)}
                    row={rows?.find((row) => row.slug === item.slug)}
                    picked={item.slug === picked}
                    small={zoom === 0}
                    onPick={() => setPicked(item.slug)}
                  />
                ))}
              </div>
            )
          })}
        </div>
      </div>

      {time && (
        <p className="glass pointer-events-none absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold lg:top-5 lg:left-5">
          <SkyIcon weather={weatherIn(time)} night={time.part === 'night'} />
          {spoken(time)}
          <span className="font-medium text-white/70">{weatherIn(time)}</span>
        </p>
      )}
      <div className="absolute top-[calc(env(safe-area-inset-top)+3.75rem)] left-3 flex flex-col gap-2 lg:top-20 lg:left-5 lg:gap-2.5 tips">
        <PaperButton />
        <ThinkingButton />
        {/* On a phone the island is off to the side. This only looks over there: going is a tap on it. */}
        <button type="button" onClick={() => lookAt(NIGHT_ISLAND)} aria-label="Look across the bridge" className="glass relative grid size-11 place-items-center rounded-full text-[#ff9ecb] lg:hidden">
          <MoonStar aria-hidden className="size-5" />
        </button>
        <button type="button" onClick={() => overlays.open({ kind: 'maker' })} aria-label="Imagine someone" className="glass relative hidden size-11 place-items-center rounded-full lg:grid">
          <UserRoundPlus aria-hidden className="size-5" />
        </button>
      </div>
      <div className="glass absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 flex flex-col rounded-full lg:top-5 lg:right-5">
        <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} className="grid size-11 place-items-center disabled:opacity-35">
          <Plus aria-hidden className="size-5" />
        </button>
        <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} className="grid size-11 place-items-center disabled:opacity-35">
          <Minus aria-hidden className="size-5" />
        </button>
      </div>

      <p className="pointer-events-none absolute right-5 bottom-5 hidden text-xs text-white/70 [text-shadow:0_1px_4px_black] lg:block">Everyone here is an AI character. Some parts are 18+.</p>

      {/* A desktop shows one thing to do at a time, and the town behind it. */}
      {known.length > 0 && (
        <div className={`${spirit ? 'hidden' : ''} absolute inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] bg-gradient-to-t from-black/75 to-transparent pt-8 one-thing lg:right-auto lg:bg-none lg:pt-0`}>
          <CaseCard />
          {!expected && first?.now && (
            <Greet person={first} line={<><span className="font-bold">Start with {first.spirit.name}.</span> <span className="text-muted">At {PLACES[first.now.place].name}, {first.now.doing}.</span></>} testId="first-hello" onGo={goTo} />
          )}
          {!expected && arrival && (
            <Greet person={arrival} line={<><span className="font-bold">{arrival.spirit.name} just got off the bus.</span> <span className="text-muted">{arrival.spirit.tagline}</span></>} testId="new-arrival" onGo={goTo} />
          )}
          {(expected || (!first && !arrival)) && <PaperCard talking={talking[0]} />}
          <People people={[...mine, ...known.filter((person) => !mine.includes(person))]} onPick={goTo} onNew={() => overlays.open({ kind: 'maker' })} />
        </div>
      )}
      <AnimatePresence>
        {spirit && (
          <PeekCard
            key={spirit.slug}
            spirit={spirit}
            now={time && whereIs(spirit, time, plans)}
            lately={scenes.find(({ who }) => who.includes(spirit.slug))}
            couple={couples.find(({ who }) => who.includes(spirit.slug))}
            bonded={bonds.has(spirit.slug)}
            row={rows?.find((row) => row.slug === spirit.slug)}
            onClose={() => setPicked(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

/** After Dark, over the bridge. It is night there whatever the time is in town, and all of it is the way in. */
function NightIsland({ small }: { small: boolean }) {
  return (
    <Link
      href="/after-dark"
      aria-label="After Dark, 18+"
      draggable={false}
      style={{ ...at(NIGHT_ISLAND), width: `${(NIGHT_ISLAND.width / SHEET.width) * 100}%`, height: `${(NIGHT_ISLAND.height / SHEET.height) * 100}%` }}
      className="night-island group absolute z-[5] flex -translate-1/2 justify-center"
    >
      <span className={`neon absolute bottom-[88%] flex items-center gap-2 leading-none font-bold tracking-tight whitespace-nowrap transition-transform group-hover:scale-105 ${small ? 'text-xl' : 'text-2xl lg:text-3xl'}`}>
        After Dark <span className="rounded-full border border-current px-1.5 py-1 text-[0.6875rem] leading-none tracking-normal">18+</span>
      </span>
    </Link>
  )
}

function SkyIcon({ weather, night }: { weather: Weather; night: boolean }) {
  const Icon = SKY[weather]
  return night && weather === 'clear' ? <MoonStar aria-hidden className="size-4" /> : <Icon aria-hidden className="size-4" />
}

/** Fingers scroll by themselves. A mouse has to be taught, without its drags counting as clicks. */
function useMouseDrag(frame: RefObject<HTMLDivElement | null>) {
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button === 0) from.current = { x: event.clientX, y: event.clientY, moved: false }
    },
    onPointerMove: (event: React.PointerEvent) => {
      const start = from.current
      if (!start || !frame.current) return
      if (!(event.buttons & 1)) return void (from.current = null)
      const [dx, dy] = [event.clientX - start.x, event.clientY - start.y]
      if (!start.moved && Math.hypot(dx, dy) < 5) return
      frame.current.scrollBy(-dx, -dy)
      from.current = { x: event.clientX, y: event.clientY, moved: true }
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (from.current?.moved) event.stopPropagation()
      from.current = null
    },
  }
}

/** A place, with a glow that grows with how many people are there. Its picture is the last thing posted there that they have not seen. */
function PlaceMark({ id, busy, posts, small, onOpen }: { id: PlaceId; busy: number; posts: StoryFrame[]; small: boolean; onOpen: () => void }) {
  const { name, district, ...point } = PLACES[id]
  const { color } = DISTRICTS[district]
  const seen = useSeenStories()
  const Icon = ICONS[id]
  const glow = (small ? 60 : 96) + busy * (small ? 22 : 36)
  const fresh = posts.findLast((frame) => !seen.includes(frame.id))
  const latest = fresh ?? posts.at(-1)
  return (
    <div style={at(point)} className="absolute">
      {busy > 0 && <span aria-hidden className="pointer-events-none absolute -translate-1/2 rounded-full opacity-65" style={{ width: glow, height: glow, background: `radial-gradient(closest-side, ${color}, transparent)` }} />}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onOpen()
        }}
        aria-label={`${name}, ${busy || 'nobody'} here${fresh ? ', new pictures' : ''}`}
        data-testid={`place-${id}`}
        data-busy={busy}
        className={`absolute -top-3 flex -translate-x-1/2 flex-col items-center gap-1 ${small ? 'min-w-7' : 'min-h-11 min-w-14'}`}
      >
        {latest && !small ? (
          <span className="rounded-[13px] p-[2.5px] shadow-lg" style={{ background: fresh ? `linear-gradient(135deg, ${color}, #fff)` : 'rgb(255 255 255 / 0.45)' }}>
            <span className="relative block size-10 overflow-hidden rounded-[11px] border-2 border-ink bg-raised">
              <Image src={latest.url} unoptimized alt="" fill sizes="40px" className="object-cover object-[50%_25%]" />
            </span>
          </span>
        ) : (
          <span aria-hidden className={`grid place-items-center rounded-md border-[1.5px] text-white shadow-md ${small ? 'mt-0.5 size-4.5' : 'size-6'} ${fresh ? 'border-lit' : 'border-white'}`} style={{ background: `color-mix(in srgb, ${color} 62%, #14161f)` }}>
            <Icon className={small ? 'size-2.5' : 'size-3.5'} strokeWidth={2.4} />
          </span>
        )}
        {!small && <span className="town-place text-xs leading-none font-bold whitespace-nowrap">{name}</span>}
      </button>
    </div>
  )
}

/** Someone worth walking over to. */
function Greet({ person: { spirit }, line, testId, onGo }: { person: { spirit: PublicSpirit }; line: ReactNode; testId: string; onGo: (slug: string) => void }) {
  return (
    <div data-testid={testId} className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur-xl">
      <Avatar spirit={spirit} size={44} />
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug">{line}</p>
      <button type="button" onClick={() => onGo(spirit.slug)} className="btn btn-lit shrink-0 px-4 whitespace-nowrap">
        Go over
      </button>
    </div>
  )
}

/** Everyone you could go and see, along the bottom of a phone. A desktop shows the whole town instead. */
function People({ people, onPick, onNew }: { people: { spirit: PublicSpirit }[]; onPick: (slug: string) => void; onNew: () => void }) {
  const { framesOf } = useStories()
  const seen = useSeenStories()
  return (
    <ul aria-label="People in town" className="scroll-area flex gap-2.5 px-3 py-1.5 lg:hidden">
      <li className="shrink-0">
        <button type="button" onClick={onNew} aria-label="Imagine someone" className="grid size-[55px] place-items-center rounded-full border-2 border-dashed border-white/60 bg-black/50">
          <UserRoundPlus aria-hidden className="size-6" />
        </button>
      </li>
      {people.map(({ spirit }) => {
        const latest = framesOf(spirit).at(-1)
        const fresh = latest?.at && !seen.includes(latest.id)
        return (
          <li key={spirit.slug} className="shrink-0">
            <button type="button" onClick={() => onPick(spirit.slug)} aria-label={`Find ${spirit.name}`} className="block">
              <span className="block shrink-0 rounded-full p-[2.5px]" style={{ background: fresh ? `linear-gradient(135deg, ${spirit.accent}, ${spirit.accentAlt})` : 'rgb(255 255 255 / 0.35)' }}>
                <span className="block rounded-full border-2 border-ink">
                  <Avatar spirit={spirit} size={46} />
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Pin({ spirit, bonded, row, picked, small, onPick }: { spirit: PublicSpirit; bonded: boolean; row?: InboxRow; picked: boolean; small: boolean; onPick: () => void }) {
  const size = small ? 32 : 46
  const pip = row && PIP[row.status]
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onPick()
      }}
      aria-expanded={picked}
      aria-label={bonded ? spirit.name : `${spirit.name}, not met yet`}
      data-testid={`pin-${spirit.slug}`}
      data-bonded={bonded}
      className={`relative flex flex-col items-center ${picked ? 'z-10' : ''} ${small ? 'px-0.5' : 'min-w-13 px-1'}`}
    >
      <span className={`relative rounded-full transition-transform duration-200 ${picked ? 'scale-115' : ''}`}>
        {bonded ? (
          <span
            className="block rounded-full"
            style={{ boxShadow: `0 0 0 2.5px ${spirit.accent}, 0 0 22px 5px color-mix(in srgb, ${spirit.accent} 70%, transparent), 0 0 60px 14px color-mix(in srgb, ${spirit.accentAlt} 35%, transparent)` }}
          >
            <Avatar spirit={spirit} size={size} />
          </span>
        ) : (
          <span className="block rounded-full shadow-lg ring-2 ring-white">
            <Avatar spirit={spirit} size={size} />
          </span>
        )}
        {pip && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-4 rounded-[5px] border-2 border-ink" style={{ background: pip }} />}
      </span>
      {!small && <span className="z-10 -mt-1.5 rounded-full bg-black/80 px-1.5 py-0.5 text-[0.6875rem] leading-tight font-semibold text-white">{spirit.name}</span>}
    </button>
  )
}

function PeekCard({ spirit, couple, now: doing, lately, bonded, row, onClose }: { spirit: PublicSpirit; now: Doing | null; /** The last thing that happened to them. */ lately?: TownSceneDto; couple?: CoupleDto; bonded: boolean; row?: InboxRow; onClose: () => void }) {
  const spark = useSpark()
  const { open } = useOverlays()
  const { framesOf } = useStories()
  const partner = useSpirit(couple?.who.find((slug) => slug !== spirit.slug) ?? '')
  const now = useNow()
  const district = DISTRICTS[spirit.district]
  const story = framesOf(spirit).length > 0 && (
    <button type="button" onClick={() => open({ kind: 'story', slug: spirit.slug })} className="btn btn-quiet flex-1">
      <Play aria-hidden className="size-4" fill="currentColor" /> Story
    </button>
  )
  return (
    <motion.section
      aria-label={spirit.name}
      data-testid="peek-card"
      className="absolute inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 rounded-2xl lg:right-auto lg:bottom-5 lg:left-5 lg:w-[26rem] border border-line bg-card/95 p-4 backdrop-blur-xl"
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 30, opacity: 0, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
    >
      <div className="flex items-start gap-3.5">
        <span className="block shrink-0 overflow-hidden rounded-full">
          <Avatar spirit={spirit} size={60} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-lg leading-tight font-bold">
            {spirit.name}
            {spirit.origin !== 'TOWN' && <span className="rounded-full bg-white/12 px-2 py-0.5 text-xs font-semibold">{ORIGINS[spirit.origin]}</span>}
            {row && <StreakBadge streak={row.streak} />}
          </p>
          <p className="text-sm font-medium" style={{ color: `color-mix(in srgb, ${district.color} 70%, white)` }}>
            {doing ? PLACES[doing.place].name : district.name}
            {row && row.level > 0 && <span className="text-muted"> · {LEVELS[row.level].name}</span>}
            {partner && <span className="text-white"> · {couple?.state === 'married' ? 'Married to' : 'With'} {partner.name}</span>}
          </p>
          <p className="mt-1 text-[0.9375rem] leading-snug text-muted">{doing ? `Right now: ${doing.doing}` : spirit.tagline}</p>
          {lately && (
            <button type="button" onClick={() => open({ kind: 'scene', id: lately.id })} className="mt-2 w-full border-t border-line pt-2 text-left text-[0.9375rem] leading-snug">
              <span className="line-clamp-2">{lately.happened}</span>
              <span className="font-semibold text-you">Listen in</span>
            </button>
          )}
          {row && (
            <div className="mt-1.5">
              <StatusLine status={row.status} age={now ? shortAge(row.at, now) : ''} />
            </div>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mt-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-muted">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="mt-3.5 flex gap-2.5">
        {story}
        {bonded ? (
          <Link href={`/inbox/${spirit.slug}`} className="btn btn-plain flex-[1.6]">
            Open chat
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              onClose()
              void spark(spirit.slug)
            }}
            className="btn btn-plain flex-[1.6]"
          >
            Say hi
          </button>
        )}
      </div>
    </motion.section>
  )
}

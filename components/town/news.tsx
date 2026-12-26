'use client'

import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, type TapInfo } from 'motion/react'
import { Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { useBonds, useSpirits, useStories, useTown } from '@/lib/client/data'
import { intend } from '@/lib/client/intents'
import { useSpark } from '@/lib/client/spark'
import { bulletinStore } from '@/lib/client/stores'
import { tuneIn, tvSpeaker } from '@/lib/client/tv'
import { ANCHOR, CHANNEL, programme } from '@/lib/news'
import { eventOf, PLACES, sinceSix } from '@/lib/town'
import type { BulletinDto, PublicSpirit } from '@/lib/types'

type Part = BulletinDto['parts'][number]
const STUDIO: Partial<Record<Part['kind'], string>> = { hello: '/media/town/news-desk.webp', vote: '/media/town/news-desk.webp', bye: '/media/town/news-desk.webp', weather: '/media/town/news-weather.webp' }
/** A breath between two people talking. */
const GAP_MS = 350
/** After this, a recording that will not start is given up on. */
const WAIT_MS = 4000
const readingMs = (text: string) => Math.max(3000, (text.length / 15) * 1000)
const sentencesIn = (text: string) => text.match(/[^.!?…]+[.!?…]+["”’]?|[^.!?…]+$/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [text]

export function News({ id, onClose }: { id?: string; onClose: () => void }) {
  const { town } = useTown()
  const [chosen, setChosen] = useState(id)
  const bulletin = town?.news.find((one) => one.id === chosen) ?? town?.news[0]
  if (!bulletin) {
    return (
      <Dialog label={CHANNEL} onClose={onClose} className="pad-top bg-ink px-5">
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto grid size-11 place-items-center rounded-full bg-white/10">
          <X aria-hidden className="size-6" />
        </button>
        <p className="mt-6 text-muted">Nothing on yet. The first news is at eight in the morning.</p>
      </Dialog>
    )
  }
  return <Programme key={bulletin.id} bulletin={bulletin} onPick={setChosen} onClose={onClose} />
}

/** Tap right for the next part, left for the last one, hold to pause. */
function Programme({ bulletin, onPick, onClose }: { bulletin: BulletinDto; onPick: (id: string) => void; onClose: () => void }) {
  const { town } = useTown()
  const { open } = useOverlays()
  const spirits = useSpirits()
  // An invitation to vote is no use once it has been settled. Decided once, or parts would shift while it plays.
  const [canVote] = useState(town?.paper?.day === bulletin.day && town.paper.question.open)
  const parts = useMemo(() => bulletin.parts.filter((part) => part.kind !== 'vote' || part.scene || canVote), [bulletin.parts, canVote])
  const [at, setAt] = useState(0)
  /** The part whose sound is running, or has been given up on. */
  const [started, setStarted] = useState(-1)
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const [muted, setMuted] = useState(false)
  const [sentence, setSentence] = useState(0)
  const part = parts.at(at) as Part | undefined
  const over = at >= parts.length
  const halted = paused || held
  const progress = useMotionValue(0)

  // Only the newest: going back to an earlier one does not make this one new again.
  const isLatest = town?.news[0]?.id === bulletin.id
  useEffect(() => {
    if (isLatest) bulletinStore.set(bulletin.id)
  }, [isLatest, bulletin.id])

  const go = useCallback(
    (step: 1 | -1) => {
      setAt((current) => Math.min(parts.length, Math.max(0, current + step)))
      setSentence(0)
      setPaused(false)
      progress.set(0)
    },
    [parts.length, progress],
  )

  // The sound of this part. The tap that opened the news may have started the first one already.
  const url = part?.voice?.url
  useEffect(() => {
    if (over) return
    const speaker = tvSpeaker()
    const begin = () => setStarted(at)
    if (!url) {
      speaker.pause()
      const timer = setTimeout(begin)
      return () => clearTimeout(timer)
    }
    const alone = new AbortController()
    if (!speaker.src.endsWith(url)) speaker.src = url
    speaker.addEventListener('playing', begin, { signal: alone.signal })
    speaker.addEventListener('error', begin, { signal: alone.signal })
    speaker.play().then(begin, (error: unknown) => {
      if (alone.signal.aborted) return
      // The browser wants a tap first. Captions carry on, and the button brings the sound back.
      if (error instanceof DOMException && error.name === 'NotAllowedError') setMuted(true)
      if (!(error instanceof DOMException && error.name === 'AbortError')) begin()
    })
    const timer = setTimeout(begin, WAIT_MS)
    return () => {
      alone.abort()
      clearTimeout(timer)
    }
  }, [at, over, url])
  useEffect(() => {
    const speaker = tvSpeaker()
    speaker.muted = muted
  }, [muted])
  useEffect(() => () => {
    const speaker = tvSpeaker()
    speaker.pause()
    speaker.removeAttribute('src')
  }, [])
  // Have the next one ready, so nobody waits between two people talking.
  const nextUrl = parts[at + 1]?.voice?.url
  useEffect(() => {
    if (nextUrl) void fetch(nextUrl).catch(() => {})
  }, [nextUrl])

  const running = !over && started === at && !halted
  const duration = part ? (part.voice ? part.voice.ms + GAP_MS : readingMs(part.text)) : 0
  const onDone = useEffectEvent(() => go(1))
  useEffect(() => {
    if (!running) return
    const speaker = tvSpeaker()
    if (url && speaker.paused && !speaker.ended) speaker.play().catch(() => {})
    const play = animate(progress, 1, { duration: ((1 - progress.get()) * duration) / 1000, ease: 'linear', onComplete: () => onDone() })
    return () => play.stop()
  }, [running, at, duration, url, progress])
  useEffect(() => {
    if (halted || over) tvSpeaker().pause()
  }, [halted, over])
  useEffect(() => {
    const onHide = () => document.hidden && setPaused(true)
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  // Captions follow the voice: a sentence takes its share of the time.
  const sentences = useMemo(() => sentencesIn(part?.text ?? ''), [part?.text])
  useMotionValueEvent(progress, 'change', (share) => {
    const total = sentences.reduce((sum, { length }) => sum + length, 0)
    let sum = 0
    const now = sentences.findIndex(({ length }) => (sum += length) / total > share)
    setSentence(now < 0 ? sentences.length - 1 : now)
  })

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(1)
    if (event.key === 'ArrowLeft') go(-1)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const surface = useRef<HTMLDivElement>(null)
  const pressedAt = useRef(0)
  const release = (point?: { x: number }) => {
    setHeld(false)
    if (!point || Date.now() - pressedAt.current > 260) return
    if (paused) return setPaused(false)
    const box = surface.current!.getBoundingClientRect()
    go(point.x - box.left - window.scrollX < box.width / 3 ? -1 : 1)
  }

  const person = (slug: string) => spirits.find((spirit) => spirit.slug === slug)
  const again = () => {
    tuneIn(parts[0]?.voice?.url)
    setStarted(-1)
    setSentence(0)
    progress.set(0)
    setAt(0)
  }
  const speaking = part && person(part.who)
  const heard = part?.scene && town?.scenes.some(({ id }) => id === part.scene) ? part.scene : null

  return (
    <Dialog label={CHANNEL} onClose={onClose} className="overflow-hidden bg-[#071238]">
      {over || !part ? (
        <After bulletin={bulletin} onAgain={again} onPick={onPick} onClose={onClose} />
      ) : (
        <>
          <Picture key={at} part={part} people={part.kind === 'quote' ? [person(part.who)] : part.cast.map(person)} />
          <motion.div
            ref={surface}
            data-testid="news-surface"
            className="absolute inset-0 touch-none"
            onTapStart={() => {
              pressedAt.current = Date.now()
              setHeld(true)
            }}
            onTap={(_event: unknown, { point }: TapInfo) => release(point)}
            onTapCancel={() => release()}
          />
        </>
      )}
      {!over && part && (
        <div className="pointer-events-none absolute inset-0 flex flex-col">
          <header className="pad-top bg-gradient-to-b from-black/75 to-transparent px-4 pb-10">
            <div aria-hidden className="flex gap-1">
              {parts.map((_, index) => (
                <span key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                  <motion.span className="block h-full origin-left bg-white" style={{ scaleX: index === at ? progress : index < at ? 1 : 0 }} />
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-1">
              <Six />
              <p className="ml-2 min-w-0 flex-1 leading-tight font-semibold">
                <span className="block truncate">{CHANNEL}</span>
                <span className="block truncate text-xs font-medium text-white/80">
                  {programme(bulletin.hour)}
                  {bulletin.day !== town?.day && ', yesterday'}
                </span>
              </p>
              <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play' : 'Pause'} className="pointer-events-auto grid size-11 place-items-center rounded-full">
                {paused ? <Play aria-hidden className="size-5" fill="currentColor" /> : <Pause aria-hidden className="size-5" fill="currentColor" />}
              </button>
              {part.voice && (
                <button
                  type="button"
                  onClick={() => {
                    if (muted) void tvSpeaker().play().catch(() => {})
                    setMuted(!muted)
                  }}
                  aria-label={muted ? 'Sound on' : 'Sound off'}
                  className={`pointer-events-auto grid size-11 place-items-center rounded-full ${muted ? 'bg-white text-ink' : ''}`}
                >
                  {muted ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
                </button>
              )}
              <button type="button" onClick={onClose} aria-label="Close" className="pointer-events-auto grid size-11 place-items-center rounded-full">
                <X aria-hidden className="size-6" />
              </button>
            </div>
          </header>
          <div className="sr-only">
            <button type="button" onClick={() => go(-1)} className="pointer-events-auto">
              Previous part
            </button>
            <button type="button" onClick={() => go(1)} className="pointer-events-auto">
              Next part
            </button>
          </div>

          <div className="flex-1" />
          {(heard || part.kind === 'vote') && (
            <div className="px-4 pb-3">
              <button
                type="button"
                onClick={() => {
                  setPaused(true)
                  open(heard ? { kind: 'scene', id: heard } : { kind: 'paper' })
                }}
                className="btn btn-plain pointer-events-auto"
              >
                {part.kind !== 'vote' ? 'Hear the whole thing' : heard ? 'See how it went' : 'Have your say'}
              </button>
            </div>
          )}
          <motion.div key={at} initial={{ x: '-100%' }} animate={{ x: 0 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
            {part.kind === 'quote' ? (
              <p className="inline-block bg-white px-4 py-2 leading-tight text-[#071238]">
                <span className="block font-sign text-2xl leading-none font-extrabold">{speaking?.name}</span>
                {part.place && <span className="mt-0.5 block text-sm font-medium">{PLACES[part.place].name}</span>}
              </p>
            ) : (
              <h2 className="bg-[#ffd426] px-4 py-2.5 font-sign text-[2rem] leading-[0.95] font-extrabold text-balance text-[#071238]">{part.title}</h2>
            )}
          </motion.div>
          <div className="flex min-h-[6.75rem] items-center bg-[#0d1f63] px-4 py-3">
            <p data-testid="news-caption" className="text-[1.125rem] leading-snug font-medium text-pretty">
              {part.kind === 'quote' ? `“${part.text}”` : sentences[Math.min(sentence, sentences.length - 1)]}
            </p>
          </div>
          <Ticker bulletin={bulletin} />
        </div>
      )}
    </Dialog>
  )
}

const Six = () => (
  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[#ffd426] font-sign text-[1.75rem] leading-none font-black text-[#071238]">
    6
  </span>
)

/** The studio, or the people it is about: their latest photo from today, or else their profile picture. */
function Picture({ part, people }: { part: Part; people: (PublicSpirit | undefined)[] }) {
  const { framesOf } = useStories()
  const studio = STUDIO[part.kind]
  const shots = studio ? [{ url: studio, own: false, key: 'studio' }] : people.flatMap((spirit) => {
    if (!spirit) return []
    const photo = framesOf(spirit).findLast((frame) => frame.at)
    return [{ url: photo?.url ?? spirit.teaserUrl, own: Boolean(photo), key: spirit.slug }]
  })
  return (
    <div className="absolute inset-0 flex gap-1">
      {shots.map(({ url, own, key }, index) => (
        <motion.div key={key} className="relative flex-1 overflow-hidden" initial={studio ? false : { x: index ? '100%' : '-100%' }} animate={{ x: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
          <motion.div className="absolute inset-0" initial={{ scale: 1 }} animate={{ scale: studio ? 1.04 : 1.1 }} transition={{ duration: 16, ease: 'linear' }}>
            <Image src={url} unoptimized={own} alt="" fill sizes="430px" priority className="object-cover object-[50%_20%] select-none" draggable={false} />
          </motion.div>
        </motion.div>
      ))}
    </div>
  )
}

/** What is going on besides: things that happened since it was made come first. */
function Ticker({ bulletin }: { bulletin: BulletinDto }) {
  const { town } = useTown()
  const spirits = useSpirits()
  const [lines] = useState(() => {
    if (!town) return []
    const names = (slugs: string[]) => slugs.map((slug) => spirits.find((spirit) => spirit.slug === slug)?.name ?? slug).join(' and ')
    const since = town.scenes.filter(({ day, hour }) => day > bulletin.day || (day === bulletin.day && sinceSix(hour) > sinceSix(bulletin.hour)))
    return [
      ...since.slice(0, 3).map(({ happened }) => `Just in: ${happened}`),
      `Today, ${eventOf(town.day)}.`,
      ...town.plans.filter(({ who }) => who.length > 1).slice(0, 3).map((plan) => `Later: ${names(plan.who)}, ${plan.what}, ${PLACES[plan.place].name}.`),
      ...town.ties.slice(0, 4).map(({ note }) => note),
    ]
  })
  const strip = lines.map((line) => <span key={line} className="after:mx-4 after:text-[#c9302c] after:content-['●']">{line}</span>)
  return (
    <div aria-hidden className="overflow-hidden bg-white pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] text-[0.9375rem] font-semibold whitespace-nowrap text-[#071238]">
      <div className="flex w-max animate-ticker" style={{ animationDuration: `${Math.max(20, lines.join('').length / 7)}s` }}>
        <div className="shrink-0">{strip}</div>
        <div className="shrink-0">{strip}</div>
      </div>
    </div>
  )
}

function After({ bulletin, onAgain, onPick, onClose }: { bulletin: BulletinDto; onAgain: () => void; onPick: (id: string) => void; onClose: () => void }) {
  const { town } = useTown()
  const { open } = useOverlays()
  const bonds = useBonds()
  const spark = useSpark()
  const router = useRouter()
  const earlier = town?.news.filter(({ id }) => id !== bulletin.id) ?? []
  const lead = bulletin.parts.find(({ kind }) => kind === 'story')?.title
  const ask = () => {
    const text = `I saw you on the news. “${lead}”? What’s the real story there?`
    onClose()
    if (!bonds.has(ANCHOR)) return void spark(ANCHOR, text)
    intend({ slug: ANCHOR, send: { text, kind: 'text' } })
    router.push(`/inbox/${ANCHOR}`)
  }
  return (
    <AnimatePresence>
      <motion.div className="scroll-area pad-top pad-bottom absolute inset-0 flex flex-col px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="flex items-center justify-between">
          <Six />
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 place-items-center rounded-full">
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <h2 className="mt-10 font-sign text-5xl leading-none font-extrabold text-balance">That was the news</h2>
        <p className="mt-3 text-white/80">Next on at eight, one, six and ten.</p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button type="button" onClick={ask} className="btn btn-plain">
            Ask Omar about it
          </button>
          <div className="flex gap-2.5">
            <button type="button" onClick={onAgain} className="btn btn-quiet flex-1">
              <RotateCcw aria-hidden className="size-4" />
              Watch again
            </button>
            {town?.paper && (
              <button type="button" onClick={() => open({ kind: 'paper' })} className="btn btn-quiet flex-1">
                Read the paper
              </button>
            )}
          </div>
        </div>
        {earlier.length > 0 && (
          <section className="mt-9">
            <h3 className="font-sign text-2xl font-bold">Earlier</h3>
            <ul className="mt-1 divide-y divide-white/15">
              {earlier.map((one) => (
                <li key={one.id}>
                  <button
                    type="button"
                    onClick={() => {
                      tuneIn(one.parts[0]?.voice?.url)
                      onPick(one.id)
                    }}
                    className="flex min-h-14 w-full items-center gap-3 py-3 text-left leading-snug"
                  >
                    <Play aria-hidden className="size-4 shrink-0" fill="currentColor" />
                    <span>
                      <span className="block text-sm text-white/75">
                        {programme(one.hour)}
                        {one.day !== town?.day && ', yesterday'}
                      </span>
                      <span className="font-semibold">{one.parts.find(({ kind }) => kind === 'story')?.title}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </motion.div>
    </AnimatePresence>
  )
}

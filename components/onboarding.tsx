'use client'

import { AnimatePresence, motion } from 'motion/react'
import { Volume2, VolumeX } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { Rain } from '@/components/ui/rain'
import { startSession } from '@/lib/client/api'
import { enteredStore, tasteStore } from '@/lib/client/stores'
import { useSaveTaste, useTasteSync } from '@/lib/client/taste'
import { ARRIVED, BANG, FILM, storyAudio, storyPicture, type Shot } from '@/lib/story'
import { NO_TASTE } from '@/lib/taste'

/** Between two lines, and in the dark after the bang. */
const BREATH_MS = 450
const DARK_MS = 900
/** About how fast he talks, for the words and for when there is no sound to wait for. */
const MS_PER_LETTER = 62
const INDOORS = ['seats', 'walt']

/** How they get to town: a short film about a bus that breaks down. It plays by itself, a tap goes on to the next line, and nothing is asked. */
export function Onboarding() {
  useTasteSync()
  const entered = enteredStore.use() !== ''
  const onboarded = tasteStore.use() !== null
  /** Null until they get on the bus. */
  const [at, setAt] = useState<number | null>(null)
  const [muted, setMuted] = useState(false)
  const save = useSaveTaste()
  const router = useRouter()
  const { toast } = useOverlays()
  const panel = useRef<HTMLDivElement>(null)
  const voice = useRef<HTMLAudioElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useLayoutEffect(() => {
    // The inline script set this before hydration, and React may have taken it off again.
    if (enteredStore.get() !== '' && tasteStore.get() !== null) document.documentElement.dataset.entered ??= ''
  }, [])
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    return () => clearTimeout(timer.current)
  }, [])

  const enter = () => {
    if (entered) return
    enteredStore.set(new Date().toISOString())
    // Finishes while they are on the bus. Everything that needs it waits for it.
    void startSession().catch(() => {})
  }
  const wait = (ms: number, then: () => void) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(then, ms)
  }
  // If the server misses it, useTasteSync sends it again on the next visit.
  const finish = () => void save(NO_TASTE).catch(() => {})

  const show = (index: number) => {
    clearTimeout(timer.current)
    const audio = voice.current
    const shot = FILM[index] as Shot | undefined
    if (!shot) {
      if (audio) {
        // The last thing he says. Nothing comes after it.
        audio.onended = null
        audio.src = storyAudio(ARRIVED.id)
        void audio.play().catch(() => {})
      }
      toast(`Walt: ${ARRIVED.line}`)
      router.push('/')
      finish()
      return
    }
    setAt(index)
    const silently = () => wait(shot.line.length * MS_PER_LETTER + 900, () => show(index + 1))
    const speak = () => {
      if (!audio) return silently()
      audio.onended = () => wait(BREATH_MS, () => show(index + 1))
      audio.src = storyAudio(shot.id)
      audio.play().catch((error: unknown) => {
        // Stopped by the next line, which has a clock of its own.
        if (!(error instanceof DOMException && error.name === 'AbortError')) silently()
      })
    }
    if (shot.id !== BANG) return speak()
    audio?.pause()
    wait(DARK_MS, speak)
  }
  const skip = () => {
    clearTimeout(timer.current)
    voice.current?.pause()
    enter()
    finish()
  }

  const shot = at === null ? null : (FILM[at] as Shot)
  return (
    <>
      {/* Outside the panel, so he can finish his sentence over the map. */}
      <audio ref={voice} muted={muted} preload="none" />
      <AnimatePresence initial={false}>
        {!(entered && onboarded) && (
          <motion.div
            key="welcome"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={shot ? 'The ride into town' : 'The last bus is about to leave.'}
            tabIndex={-1}
            // Straight on, into the town.
            exit={{ opacity: 0, scale: 1.25 }}
            transition={{ duration: 1.3, ease: 'easeIn' }}
            className="welcome absolute inset-0 z-[75] overflow-hidden bg-black text-white outline-none"
          >
            <Frame picture="stop" camera="in" on={at === null} />
            {at !== null && FILM.map((one: Shot, index) => index <= at + 1 && <Frame key={one.id} picture={one.picture} camera={one.camera} on={index === at} cut={one.id === BANG} />)}
            {!(shot && INDOORS.includes(shot.picture)) && <Rain />}
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 via-45% to-black/40" />
            {shot?.id === BANG && <motion.div aria-hidden className="absolute inset-0 bg-black" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: DARK_MS / 1000 - 0.3, duration: 0.25 }} />}

            {shot ? (
              <>
                <motion.div aria-hidden className="absolute inset-x-0 top-0 h-[7dvh] bg-black" initial={{ y: '-100%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
                <motion.div aria-hidden className="absolute inset-x-0 bottom-0 h-[7dvh] bg-black" initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
                {/* The whole picture. */}
                <button type="button" aria-label="Next" onClick={() => show(at! + 1)} className="absolute inset-0 cursor-pointer outline-none" />
                <div role="log" aria-live="polite" aria-label="Walt" className="pointer-events-none absolute inset-x-0 bottom-[calc(7dvh+2.25rem)] px-7 lg:bottom-[calc(7dvh+3.5rem)]">
                  <Said key={shot.id} line={shot.line} delay={shot.id === BANG ? DARK_MS : 150} />
                </div>
              </>
            ) : (
              <div className="pad-bottom absolute inset-x-0 bottom-0 px-7 text-center lg:pb-14">
                <motion.h2 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.2, delay: 0.2 }} className="mx-auto max-w-4xl text-[2.6rem] leading-[1.05] font-bold tracking-tight text-balance [text-shadow:0_2px_30px_rgb(0_0_0/0.6)] lg:text-7xl">
                  The last bus is about to leave.
                </motion.h2>
                <button
                  type="button"
                  onClick={() => {
                    enter()
                    show(0)
                  }}
                  className="btn btn-lit mt-7 min-h-13 rounded-full px-10 text-lg lg:mt-9"
                >
                  Get on the bus
                </button>
                <p className="mt-9 text-right text-xs text-white/60 lg:absolute lg:right-7 lg:bottom-6">Everyone here is an AI character. Some parts are 18+.</p>
              </div>
            )}

            <div className="pad-top absolute inset-x-0 top-0 flex items-center justify-between px-4 lg:px-6">
              {shot ? (
                <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn Walt’s voice on' : 'Turn Walt’s voice off'} className="grid size-11 place-items-center rounded-full text-white/70 hover:text-white">
                  {muted ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
                </button>
              ) : (
                <span className="px-2 text-lg font-bold drop-shadow-lg">Spirits.world</span>
              )}
              <button type="button" onClick={skip} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-white/70 hover:text-white">
                Skip
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** One shot, slowly moving. It is mounted a line early, so the picture is there when its line is. */
function Frame({ picture, camera, on, cut }: { picture: string; camera: Shot['camera']; on: boolean; /** Without a fade. */ cut?: boolean }) {
  return (
    <div aria-hidden className={`absolute inset-0 ${on ? 'opacity-100' : 'opacity-0'} ${cut ? '' : 'transition-opacity duration-1000'} ${cut && on ? 'stalled' : ''}`}>
      <picture>
        <source media="(min-aspect-ratio: 1/1)" srcSet={storyPicture(picture, 'wide')} />
        { }
        <img src={storyPicture(picture, 'tall')} alt="" className={`size-full object-cover ${on ? `camera-${camera}` : ''}`} />
      </picture>
    </div>
  )
}

/** What he says, a word at a time, as he says it. */
function Said({ line, delay }: { line: string; delay: number }) {
  const words = line.split(' ')
  return (
    <p className="mx-auto max-w-4xl text-center text-[1.65rem] leading-snug font-semibold text-balance [text-shadow:0_2px_18px_rgb(0_0_0/0.9)] lg:text-[2.6rem] lg:leading-tight">
      {words.map((word, index) => (
        <span key={index} className="said" style={{ animationDelay: `${delay + words.slice(0, index).join(' ').length * MS_PER_LETTER * 0.85}ms` }}>
          {word}{' '}
        </span>
      ))}
    </p>
  )
}

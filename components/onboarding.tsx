'use client'

import { AnimatePresence, motion } from 'motion/react'
import { MessageCircle, Moon, Search, Volume2, VolumeX } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { startSession } from '@/lib/client/api'
import { useSpirit } from '@/lib/client/data'
import { enteredStore, tasteStore } from '@/lib/client/stores'
import { useSaveTaste, useTasteSync } from '@/lib/client/taste'
import { STORY, storyAudio, type Chapter } from '@/lib/story'
import { NO_TASTE } from '@/lib/taste'

/** How they get to town: a ride with Walt, who tells it, until the bus breaks down. Nothing is asked, and it can be skipped at any point. */
export function Onboarding() {
  useTasteSync()
  const entered = enteredStore.use() !== ''
  const onboarded = tasteStore.use() !== null
  const [scene, setScene] = useState<'stop' | 'ride' | 'stuck'>('stop')
  const [muted, setMuted] = useState(false)
  const save = useSaveTaste()
  const router = useRouter()
  const { toast } = useOverlays()
  const panel = useRef<HTMLDivElement>(null)
  const voice = useRef<HTMLAudioElement>(null)

  useLayoutEffect(() => {
    // The inline script set this before hydration, and React may have taken it off again.
    if (enteredStore.get() !== '' && tasteStore.get() !== null) document.documentElement.dataset.entered ??= ''
  }, [])
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [scene])

  const enter = () => {
    if (entered) return
    enteredStore.set(new Date().toISOString())
    // Finishes while they are on the bus. Everything that needs it waits for it.
    void startSession().catch(() => {})
  }
  const tell = (chapter: Chapter) => {
    if (!voice.current) return
    voice.current.src = storyAudio(chapter)
    // Everything he says is on the screen too.
    void voice.current.play().catch(() => {})
  }
  const goOn = (next: 'ride' | 'stuck') => {
    setScene(next)
    tell(next)
  }
  // If the server misses it, useTasteSync sends it again on the next visit.
  const finish = () => void save(NO_TASTE).catch(() => {})
  const skip = () => {
    voice.current?.pause()
    enter()
    finish()
  }

  const top = (
    <>
      {scene === 'stop' ? (
        <span className="px-3 font-bold text-white drop-shadow-lg lg:invisible">Spirits.world</span>
      ) : (
        <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn Walt’s voice on' : 'Turn Walt’s voice off'} className="grid size-11 place-items-center rounded-full text-white/80 hover:text-white">
          {muted ? <VolumeX aria-hidden className="size-6" /> : <Volume2 aria-hidden className="size-6" />}
        </button>
      )}
      <button type="button" onClick={skip} className="min-h-11 rounded-lg px-3 font-semibold text-white/80 hover:text-white">
        Skip
      </button>
    </>
  )
  return (
    <>
      {/* Outside the panel, so he can finish his sentence over the map. The engine gives up when he has had his say. */}
      <audio ref={voice} muted={muted} preload="none" onEnded={() => scene === 'ride' && goOn('stuck')} />
      <AnimatePresence initial={false}>
        {!(entered && onboarded) && (
          <motion.div
            key="welcome"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-title"
            tabIndex={-1}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            className="welcome absolute inset-0 z-[75] overflow-hidden bg-ink outline-none"
          >
            {scene === 'stop' && (
              <BusStop
                top={top}
                onGo={() => {
                  enter()
                  goOn('ride')
                }}
              />
            )}
            {scene === 'ride' && <Telling key="ride" chapter="ride" picture="/media/town/bus-ride.webp" moves="riding" title="The ride in" go="Look out of the window" onGo={() => goOn('stuck')} top={top} />}
            {scene === 'stuck' && (
              <Telling
                key="stuck"
                chapter="stuck"
                picture="/media/town/bus-stuck.webp"
                moves="stalled"
                title="Bang."
                go="Walk into town"
                onGo={() => {
                  tell('town')
                  toast(`Walt: ${STORY.town.join(' ')}`)
                  router.push('/')
                  finish()
                }}
                top={top}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** A picture beside the words on a wide screen, and above or behind them on a phone. The pictures are upright, so they are never stretched across a desktop. */
function Scene({ picture, moves = '', behind = false, top, footer, children }: { picture: string; /** What the bus is doing, from globals.css. */ moves?: string; /** On a phone: fills the screen, with the words over the bottom of it. */ behind?: boolean; top: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="relative grid h-full lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className={`absolute inset-x-0 top-0 overflow-clip lg:relative lg:h-auto ${behind ? 'h-[72%] max-lg:[@media(max-height:740px)]:h-[56%]' : 'h-[46%]'}`}>
        <div className={`absolute -inset-3 ${moves}`}>
          <Image src={picture} alt="" fill priority sizes="(max-width: 1023px) 100vw, 42vw" className={`object-cover lg:object-center ${behind ? 'object-center' : 'object-[50%_78%]'}`} />
        </div>
        <span aria-hidden className={`absolute inset-0 bg-gradient-to-t from-ink to-transparent lg:hidden ${behind ? 'from-5% to-45%' : 'to-60%'}`} />
        <p className="absolute top-7 left-8 hidden text-lg font-bold text-white drop-shadow-lg lg:block">Spirits.world</p>
      </div>
      <div className="pad-top pad-bottom relative flex min-h-0 flex-col px-6 lg:px-12 lg:py-7">
        <div className="-mx-3 flex min-h-11 shrink-0 items-center justify-between">{top}</div>
        <div className="scroll-area -mx-6 flex min-h-0 flex-1 flex-col px-6">{children}</div>
        <div className="shrink-0">{footer}</div>
      </div>
    </div>
  )
}

const TO_DO = [
  { icon: Moon, name: 'A town that never stops', line: 'People meet, fall out and make plans, even while you’re away.' },
  { icon: Search, name: 'A mystery every week', line: 'Something’s gone missing. Question four residents and find out who did it.' },
  { icon: MessageCircle, name: 'People who remember you', line: 'Text them, sit down with them, and pick up where you left off.' },
]

function BusStop({ top, onGo }: { top: ReactNode; onGo: () => void }) {
  return (
    <Scene picture="/media/town/last-bus.webp" top={top} footer={<p className="mt-4 text-right text-xs text-muted">Everyone here is an AI character. Some parts are 18+.</p>}>
      <div className="mt-auto w-full pt-6 lg:mx-auto lg:my-auto lg:max-w-lg lg:py-6">
        <h2 id="onboarding-title" className="text-3xl leading-tight font-bold text-balance lg:text-5xl">
          The last bus is about to leave.
        </h2>
        <p className="mt-3 leading-relaxed text-white/85 max-lg:[@media(max-height:740px)]:hidden lg:mt-5 lg:text-lg">It goes to a small island town where nobody knows you yet.</p>
        <ul className="mt-5 flex flex-col gap-3.5 lg:mt-8 lg:gap-5">
          {TO_DO.map(({ icon: Icon, name, line }) => (
            <li key={name} className="flex items-start gap-3.5">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-lit/15 text-lit">
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block font-bold">{name}</span>
                <span className="block text-sm leading-snug text-white/75 lg:text-base">{line}</span>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onGo} className="btn btn-lit mt-6 min-h-12 w-full text-lg lg:mt-10 lg:w-auto lg:px-10">
          Get on the bus
        </button>
      </div>
    </Scene>
  )
}

/** About how fast he talks. The lines come up as he gets to them. */
const SECONDS_PER_LETTER = 0.062

/** Walt says it, and it is there to read. */
function Telling({ chapter, picture, moves, title, go, onGo, top }: { chapter: Chapter; picture: string; moves: string; title: string; go: string; onGo: () => void; top: ReactNode }) {
  const walt = useSpirit('walt')
  const lines = STORY[chapter]
  return (
    <Scene picture={picture} moves={moves} behind top={top}>
      <div className="mt-auto w-full pt-6 lg:mx-auto lg:my-auto lg:max-w-lg lg:py-6">
        <h2 id="onboarding-title" className="text-3xl leading-tight font-bold lg:text-5xl">
          {title}
        </h2>
        <div className="mt-4 flex items-start gap-3.5 lg:mt-8">
          {walt && <Avatar spirit={walt} size={48} />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-lit">Walt</p>
            <div className="mt-1 flex flex-col gap-2 text-[1.0625rem] leading-snug text-white/90 lg:gap-3 lg:text-xl">
              {lines.map((line, index) => (
                <motion.p key={line} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.2 + lines.slice(0, index).join(' ').length * SECONDS_PER_LETTER }}>
                  {line}
                </motion.p>
              ))}
            </div>
          </div>
        </div>
        <button type="button" onClick={onGo} className="btn btn-lit mt-6 min-h-12 w-full text-lg lg:mt-10 lg:w-auto lg:px-10">
          {go}
        </button>
      </div>
    </Scene>
  )
}

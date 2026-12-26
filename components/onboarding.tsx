'use client'

import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { Check, ChevronLeft } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { THEM, toggle, VibesField } from '@/components/taste-fields'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { useSpirit, useSpirits, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { ageStore, tasteStore } from '@/lib/client/stores'
import { useSaveTaste, useTasteSync } from '@/lib/client/taste'
import { useNow } from '@/lib/client/time'
import { NO_TASTE, tasteScore, type IntentId, type Taste } from '@/lib/taste'
import { PLACES, townTime, whereIs, type Doing } from '@/lib/town'
import type { PublicSpirit } from '@/lib/types'

/** The first minutes in town, told as a story. The answers are what they do in it. Every step can be skipped. */
export function Onboarding() {
  useTasteSync()
  const confirmed = ageStore.use() !== ''
  const done = tasteStore.use() !== null
  const [arrived, setArrived] = useState(false)
  return <AnimatePresence>{confirmed && !done && (arrived ? <Steps key="onboarding" /> : <Arrival key="arrival" onGo={() => setArrived(true)} />)}</AnimatePresence>
}

/** Where the story starts. */
function Arrival({ onGo }: { onGo: () => void }) {
  const save = useSaveTaste()
  // While it fades out, the next question is already there.
  const leaving = !useIsPresent()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [])
  return (
    <>
    <div aria-hidden className="backdrop z-[74]" />
    <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby="arrival-title" aria-hidden={leaving || undefined} inert={leaving} tabIndex={-1} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="dialog pad-top pad-bottom z-[75] flex flex-col overflow-hidden bg-ink px-6">
      <Image src="/media/town/last-bus.webp" alt="" fill priority sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-top" />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink from-25% via-ink/60 via-45% to-transparent to-65%" />
      <button type="button" onClick={() => void save(NO_TASTE).catch(() => {})} className="relative -mr-2 min-h-11 self-end px-2 font-semibold text-white">
        Skip
      </button>
      <div className="relative mt-auto">
        <h2 id="arrival-title" className="text-3xl leading-tight font-bold text-balance">
          You just got off the last bus.
        </h2>
        <p className="mt-4 text-[1.0625rem] leading-relaxed text-white/85">
          There isn’t another until morning. So you’ve got a whole night in a small island town, where people have jobs, habits and friends, and nobody knows you yet.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">Everyone you’ll meet is an AI character.</p>
        <button type="button" onClick={onGo} className="btn btn-lit mt-6 w-full text-lg">
          Step into town
        </button>
      </div>
    </motion.div>
    </>
  )
}

/** The four lights they can walk towards. What someone came for, said as a place to go. */
const STOPS: { id: IntentId; picture: string; name: string; line: string }[] = [
  { id: 'company', picture: 'kitchen', name: 'Walt’s kitchen', line: 'The kettle’s on. Stay and talk as long as you like.' },
  { id: 'laugh', picture: 'shop', name: 'The corner shop', line: 'Jonah is ranking the crisps again. Loudly.' },
  { id: 'reading', picture: 'cards', name: 'Astrology and tarot', line: 'Selene reads your stars. Omar reads your cards.' },
  { id: 'learn', picture: 'dome', name: 'The observatory', line: 'Juno found something up there. Come and look.' },
]

const STEPS = ['where', 'who', 'talk', 'meet'] as const

function Steps() {
  const save = useSaveTaste()
  const spark = useSpark()
  const spirits = useSpirits()
  const { plans } = useTown()
  const now = useNow()
  const [at, setAt] = useState(0)
  const [taste, setTaste] = useState<Taste>(NO_TASTE)
  const panel = useRef<HTMLDivElement>(null)
  const step = STEPS[at]

  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [at])

  // If the server misses it, useTasteSync sends it again on the next visit.
  const finish = () => void save(taste).catch(() => {})
  const next = () => setAt(at + 1)

  const time = townTime(new Date(now))
  const likely = spirits
    .toSorted((a, b) => tasteScore(b, taste) - tasteScore(a, taste))
  const someone = likely.find((spirit) => whereIs(spirit, time, plans)) ?? likely[0]

  return (
    <>
    <div aria-hidden className="backdrop z-[74]" />
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      tabIndex={-1}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="dialog pad-top pad-bottom z-[75] flex flex-col overflow-hidden bg-ink px-6"
    >
      {step === 'meet' && someone ? (
        <Meet
          spirit={someone}
          doing={whereIs(someone, time, plans)}
          onBack={() => setAt(at - 1)}
          onAlone={finish}
          onHello={() => {
            finish()
            void spark(someone.slug)
          }}
        />
      ) : (
        <>
          <Image src="/media/town/last-bus.webp" alt="" fill sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-top opacity-25" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink from-30% to-ink/40" />
          <div className="relative -mx-3 flex min-h-11 items-center justify-between">
            {at > 0 ? <Back onClick={() => setAt(at - 1)} /> : <span />}
            <button type="button" onClick={finish} className="min-h-11 px-3 font-semibold text-white/80">
              Skip
            </button>
          </div>

          <div className="scroll-area relative -mx-6 flex min-h-0 flex-1 flex-col px-6">
            <motion.div key={step} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="my-auto py-4">
              {step === 'where' && (
                <>
                  <Title line="The lights are on all over town. Pick a few.">Where do you want to spend tonight?</Title>
                  <Stops taste={taste} onChange={setTaste} />
                </>
              )}
              {step === 'who' && (
                <>
                  <Title line="Everyone’s out tonight. These are the people you’ll run into first.">Who do you want to hang out with?</Title>
                  <Company taste={taste} onChange={setTaste} />
                </>
              )}
              {step === 'talk' && <Bench taste={taste} onChange={setTaste} />}
            </motion.div>
          </div>

          <button type="button" onClick={next} className="btn btn-lit relative mt-4 w-full text-lg">
            {step === 'where' ? (taste.intents.length ? 'Head that way' : 'Just wander') : step === 'who' ? 'Keep walking' : 'Walk into town'}
          </button>
          {step === 'talk' && (
            <p className="relative mt-3 text-center text-xs leading-relaxed text-balance text-muted">This is shared with the AI that writes the replies. Change it any time in your Profile.</p>
          )}
        </>
      )}
    </motion.div>
    </>
  )
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Back" className="grid size-11 place-items-center rounded-full">
      <ChevronLeft aria-hidden className="size-7" />
    </button>
  )
}

function Title({ line, children }: { line: string; children: string }) {
  return (
    <>
      <h2 id="onboarding-title" className="text-2xl leading-tight font-bold text-balance">
        {children}
      </h2>
      <p className="mt-3 mb-5 text-white/80">{line}</p>
    </>
  )
}

type Answers = { taste: Taste; onChange: (taste: Taste) => void }

function Picked({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full ${on ? 'bg-lit text-ink' : 'border-2 border-white/30'}`}>
      {on && <Check className="size-4" strokeWidth={3} />}
    </span>
  )
}

function Stops({ taste, onChange }: Answers) {
  return (
    <div role="group" aria-label="Places to go" className="flex flex-col gap-2">
      {STOPS.map(({ id, picture, name, line }) => {
        const on = taste.intents.includes(id)
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange({ ...taste, intents: toggle(taste.intents, id) })}
            className={`flex items-center gap-3.5 overflow-hidden rounded-2xl border pr-4 text-left transition-colors ${on ? 'border-lit bg-lit/15' : 'border-line bg-card/90'}`}
          >
            <span className="relative h-[4.5rem] w-20 shrink-0">
              <Image src={`/media/town/${picture}.webp`} alt="" fill sizes="80px" className="object-cover" />
            </span>
            <span className="min-w-0 flex-1 py-1.5">
              <span className="block font-bold">{name}</span>
              <span className="mt-0.5 block text-sm leading-snug text-white/75">{line}</span>
            </span>
            <Picked on={on} />
          </button>
        )
      })}
    </div>
  )
}

/** Shows real faces from the places they picked, so it is about people and not a form. */
function Company({ taste, onChange }: Answers) {
  const out = useSpirits()
    .toSorted((a, b) => tasteScore(b, { ...taste, meets: [] }) - tasteScore(a, { ...taste, meets: [] }))
  return (
    <div role="group" aria-label="People to hang out with" className="flex flex-col gap-2.5">
      {[...THEM, { id: null, label: 'Whoever’s around' }].map(({ id, label }) => {
        const on = id ? taste.meets.includes(id) : taste.meets.length === 0
        const faces = id ? out.filter((spirit) => spirit.gender === id) : THEM.flatMap((them) => out.find((spirit) => spirit.gender === them.id) ?? [])
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange({ ...taste, meets: id ? toggle(taste.meets, id) : [] })}
            className={`flex min-h-20 items-center gap-3.5 rounded-2xl border px-4 text-left transition-colors ${on ? 'border-lit bg-lit/15' : 'border-line bg-card/90'}`}
          >
            <span className="flex w-[7.25rem] shrink-0 -space-x-3">
              {faces.slice(0, 3).map((spirit) => (
                <Avatar key={spirit.slug} spirit={spirit} size={46} className="border-2 border-card" />
              ))}
            </span>
            <span className="flex-1 leading-tight font-bold">{label}</span>
            <Picked on={on} />
          </button>
        )
      })}
    </div>
  )
}

function Bench({ taste, onChange }: Answers) {
  const walt = useSpirit('walt')
  return (
    <>
      <div className="mb-5 flex items-center gap-3">
        {walt && <Avatar spirit={walt} size={56} />}
        <p className="text-sm leading-snug text-white/80">Walt’s on the bench at the stop. He drove that bus for thirty years. He budges up to make room.</p>
      </div>
      <Title line="Tell him a few things. Word gets around, so people will have something to say to you.">“So what do you like talking about?”</Title>
      <VibesField taste={taste} onChange={onChange} />
    </>
  )
}

/** The story hands over to a real person, wherever they are right now. */
function Meet({ spirit, doing, onBack, onAlone, onHello }: { spirit: PublicSpirit; doing: Doing | null; onBack: () => void; onAlone: () => void; onHello: () => void }) {
  return (
    <>
      <motion.div initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} className="absolute inset-0">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-top" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink from-25% via-ink/60 via-45% to-transparent to-65%" />
      </motion.div>
      <div className="relative -mx-3">
        <Back onClick={onBack} />
      </div>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.4 }} className="relative mt-auto">
        <p className="font-semibold text-white/85">Someone looks up as you walk past.</p>
        <h2 id="onboarding-title" className="mt-1 text-3xl leading-tight font-bold">
          That’s {spirit.name}.
        </h2>
        <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/85">
          {doing ? `At ${PLACES[doing.place].name}, ${doing.doing}. ` : ''}
          {spirit.tagline}
        </p>
        <button type="button" onClick={onHello} className="btn btn-lit mt-6 w-full text-lg">
          Say hi to {spirit.name}
        </button>
        <button type="button" onClick={onAlone} className="btn mt-1 w-full text-white/80">
          Look around on my own
        </button>
      </motion.div>
    </>
  )
}

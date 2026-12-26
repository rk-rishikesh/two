'use client'

import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronLeft, MessageCircle, Moon, Search } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { THEM, toggle, VibesField } from '@/components/taste-fields'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { startSession } from '@/lib/client/api'
import { useSpirit, useSpirits, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { enteredStore, tasteStore } from '@/lib/client/stores'
import { useSaveTaste, useTasteSync } from '@/lib/client/taste'
import { useNow } from '@/lib/client/time'
import { NO_TASTE, tasteScore, type IntentId, type Taste } from '@/lib/taste'
import { PLACES, townTime, whereIs, type Doing } from '@/lib/town'
import type { PublicSpirit } from '@/lib/types'

/** The first minutes in town, told as a story. The answers are what they do in it. Every step can be skipped. */
export function Onboarding() {
  useTasteSync()
  const entered = enteredStore.use() !== ''
  const onboarded = tasteStore.use() !== null
  const [step, setStep] = useState(-1)
  const save = useSaveTaste()
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    // The inline script set this before hydration, and React may have taken it off again.
    if (enteredStore.get() !== '' && tasteStore.get() !== null) document.documentElement.dataset.entered ??= ''
  }, [])
  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [step])

  const enter = () => {
    if (entered) return
    enteredStore.set(new Date().toISOString())
    // Finishes while they read on. Everything that needs it waits for it.
    void startSession().catch(() => {})
  }
  return (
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
          transition={{ duration: 0.35 }}
          className="welcome absolute inset-0 z-[75] overflow-hidden bg-ink outline-none"
        >
          {step < 0 ? (
            <Arrival
              onGo={() => {
                enter()
                setStep(0)
              }}
              onSkip={() => {
                enter()
                void save(NO_TASTE).catch(() => {})
              }}
            />
          ) : (
            <Steps at={step} onStep={setStep} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const BUS = '/media/town/last-bus.webp'

/** How the picture sits on a phone: at the top with the bus in view, faint behind a lot of text, or filling the screen with a face. */
const ON_A_PHONE = {
  top: { box: 'h-[46%]', picture: 'object-[50%_78%]', shade: 'from-ink to-transparent to-60%' },
  faint: { box: 'h-full', picture: 'object-top opacity-25', shade: 'from-ink from-30% to-ink/40' },
  face: { box: 'h-full', picture: 'object-top', shade: 'from-ink from-25% via-ink/60 via-42% to-transparent to-60%' },
}

/** A picture beside the words on a wide screen, and behind them on a phone. The pictures are upright, so they are never stretched across a desktop. */
function Scene({ picture, onPhone, top, footer, children }: { picture: string; onPhone: keyof typeof ON_A_PHONE; top: ReactNode; footer: ReactNode; children: ReactNode }) {
  const phone = ON_A_PHONE[onPhone]
  return (
    <div className="relative grid h-full lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className={`absolute inset-x-0 top-0 ${phone.box} lg:relative lg:h-auto`}>
        <Image src={picture} unoptimized={isPrivate(picture)} alt="" fill priority sizes="(max-width: 1023px) 100vw, 42vw" className={`object-cover ${phone.picture} lg:object-center lg:opacity-100`} />
        <span aria-hidden className={`absolute inset-0 bg-gradient-to-t ${phone.shade} lg:hidden`} />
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

const SkipButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="min-h-11 rounded-lg px-3 font-semibold text-white/80 hover:text-white">
    Skip
  </button>
)

const TO_DO = [
  { icon: Moon, name: 'A town that never stops', line: 'People meet, fall out and make plans, even while you’re away.' },
  { icon: Search, name: 'A mystery every week', line: 'Something’s gone missing. Question four residents and find out who did it.' },
  { icon: MessageCircle, name: 'People who remember you', line: 'Text them, sit down with them, and pick up where you left off.' },
]

/** Where the story starts. */
function Arrival({ onGo, onSkip }: { onGo: () => void; onSkip: () => void }) {
  return (
    <Scene
      picture={BUS}
      onPhone="top"
      top={
        <>
          <span className="px-3 font-bold text-white drop-shadow-lg lg:invisible">Spirits.world</span>
          <SkipButton onClick={onSkip} />
        </>
      }
      footer={<p className="mt-4 text-right text-xs text-muted">Everyone here is an AI character. Some parts are 18+.</p>}
    >
      <div className="mt-auto w-full pt-6 lg:mx-auto lg:my-auto lg:max-w-lg lg:py-6">
        <h2 id="onboarding-title" className="text-3xl leading-tight font-bold text-balance lg:text-5xl">
          You just got off the last bus.
        </h2>
        <p className="mt-3 leading-relaxed text-white/85 max-lg:[@media(max-height:740px)]:hidden lg:mt-5 lg:text-lg">There isn’t another until morning, so you’ve got a whole night in a small island town where nobody knows you yet.</p>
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
          Step into town
        </button>
      </div>
    </Scene>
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

function Steps({ at, onStep }: { at: number; onStep: (step: number) => void }) {
  const save = useSaveTaste()
  const spark = useSpark()
  const spirits = useSpirits()
  const { plans } = useTown()
  const now = useNow()
  const [taste, setTaste] = useState<Taste>(NO_TASTE)
  const step = STEPS[at]

  // If the server misses it, useTasteSync sends it again on the next visit.
  const finish = () => void save(taste).catch(() => {})
  const back = <Back onClick={() => onStep(at - 1)} />

  const time = townTime(new Date(now))
  const likely = spirits.toSorted((a, b) => tasteScore(b, taste) - tasteScore(a, taste))
  const someone = likely.find((spirit) => whereIs(spirit, time, plans)) ?? likely[0]

  if (step === 'meet' && someone) {
    return (
      <Meet
        spirit={someone}
        doing={whereIs(someone, time, plans)}
        back={back}
        onAlone={finish}
        onHello={() => {
          finish()
          void spark(someone.slug)
        }}
      />
    )
  }
  return (
    <Scene
      picture={BUS}
      onPhone="faint"
      top={
        <>
          {back}
          <Progress at={at} />
          <SkipButton onClick={finish} />
        </>
      }
      footer={
        <div className="mx-auto max-w-lg">
          <button type="button" onClick={() => onStep(at + 1)} className="btn btn-lit mt-4 min-h-12 w-full text-lg">
            {step === 'where' ? (taste.intents.length ? 'Head that way' : 'Just wander') : step === 'who' ? 'Keep walking' : 'Walk into town'}
          </button>
          {step === 'talk' && (
            <p className="mt-3 text-center text-xs leading-relaxed text-balance text-muted">This is shared with the AI that writes the replies. Change it any time in your Profile.</p>
          )}
        </div>
      }
    >
      <motion.div key={step} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="mx-auto my-auto w-full max-w-lg py-4">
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
    </Scene>
  )
}

const QUESTIONS = STEPS.length - 1
function Progress({ at }: { at: number }) {
  return (
    <span role="img" aria-label={`Step ${at + 1} of ${QUESTIONS}`} className="flex gap-1.5">
      {STEPS.slice(0, QUESTIONS).map((step, index) => (
        <span key={step} className={`h-1.5 w-7 rounded-full transition-colors ${index <= at ? 'bg-lit' : 'bg-white/20'}`} />
      ))}
    </span>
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
function Meet({ spirit, doing, back, onAlone, onHello }: { spirit: PublicSpirit; doing: Doing | null; back: ReactNode; onAlone: () => void; onHello: () => void }) {
  return (
    <Scene picture={spirit.teaserUrl} onPhone="face" top={back} footer={null}>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.4 }} className="mt-auto w-full lg:mx-auto lg:my-auto lg:max-w-lg">
        <p className="font-semibold text-white/85 lg:text-lg">Someone looks up as you walk past.</p>
        <h2 id="onboarding-title" className="mt-1 text-3xl leading-tight font-bold lg:text-5xl">
          That’s {spirit.name}.
        </h2>
        <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/85 lg:mt-5 lg:text-lg">
          {doing ? `At ${PLACES[doing.place].name}, ${doing.doing}. ` : ''}
          {spirit.tagline}
        </p>
        <div className="mt-6 flex flex-col gap-1 lg:mt-10 lg:flex-row lg:gap-3">
          <button type="button" onClick={onHello} className="btn btn-lit min-h-12 text-lg lg:px-8">
            Say hi to {spirit.name}
          </button>
          <button type="button" onClick={onAlone} className="btn min-h-12 text-white/80 hover:text-white">
            Look around on my own
          </button>
        </div>
      </motion.div>
    </Scene>
  )
}

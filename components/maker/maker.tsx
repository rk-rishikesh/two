'use client'

import { motion } from 'motion/react'
import { ChevronLeft, Dices, RefreshCw, UserRoundPlus, UsersRound, X } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Strand } from '@/components/maker/strand'
import { Dialog, useOverlays } from '@/components/overlays'
import { Scenery } from '@/components/ui/scenery'
import { Choice, toggle } from '@/components/taste-fields'
import { ApiFailure, post } from '@/lib/client/api'
import { PEOPLE, usePeople, useSpirit, useSpirits } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { tasteStore } from '@/lib/client/stores'
import { AGES, COLOURS, DETAILS, HAIR, hasColour, JOBS, likelyNames, MOST, NATURES, pickSome, randomDna, ROLES, ROOTS, STYLES, TALKS, type Dna } from '@/lib/dna'
import { VIBES, type GenderId } from '@/lib/taste'
import type { PeopleDto, PublicSpirit } from '@/lib/types'

const GENDERS: { id: GenderId; label: string }[] = [
  { id: 'WOMAN', label: 'Woman' },
  { id: 'MAN', label: 'Man' },
  { id: 'NON_BINARY', label: 'Non-binary' },
]

type Draft = Partial<Dna>
type StepId = 'who' | 'look' | 'life' | 'you' | 'name'
const STEPS: { id: StepId; title: string; twin: string; needs: (keyof Dna)[] }[] = [
  { id: 'who', title: 'Who’s moving in?', twin: 'First, the basics', needs: ['age', 'gender'] },
  { id: 'look', title: 'What do they look like?', twin: 'What do you look like?', needs: ['roots', 'hair', 'style'] },
  { id: 'life', title: 'What are they like?', twin: 'Who are you here?', needs: ['job', 'natures', 'talk'] },
  { id: 'you', title: 'And the two of you?', twin: 'What are you two into?', needs: ['role', 'vibes'] },
  { id: 'name', title: 'What are they called?', twin: 'What does your twin go by?', needs: ['name'] },
]
const ALL_NEEDS = STEPS.flatMap(({ needs }) => needs)
const has = (draft: Draft, part: keyof Dna) => (Array.isArray(draft[part]) ? (draft[part] as unknown[]).length > 0 : draft[part] !== undefined)

/** Makes someone out of taps. Nothing here can be typed, and the server checks every pick again. */
export function Maker({ onClose, slug: finished }: { onClose: () => void; /** Someone already on the way. */ slug?: string }) {
  const [slug, setSlug] = useState<string | null>(finished ?? null)
  const [name, setName] = useState('')
  const [picking, setPicking] = useState(false)
  return (
    <Dialog label="Imagine someone" onClose={onClose} className="bg-ink">
      <Scenery key={picking ? 'street' : 'stop'} src={picking ? '/media/story/lights-tall.webp' : '/media/places/depot.webp'} dim={picking} />
      <div className="pad-top pad-bottom absolute inset-0 flex flex-col px-6">
      {slug ? (
        <Arriving slug={slug} name={name} onClose={onClose} />
      ) : (
        <Picks
          onPicking={setPicking}
          onClose={onClose}
          onMade={(made, called) => {
            setName(called)
            setSlug(made)
            setPicking(false)
          }}
        />
      )}
      </div>
    </Dialog>
  )
}

function Picks({ onClose, onPicking, onMade }: { onClose: () => void; onPicking: (on: boolean) => void; onMade: (slug: string, name: string) => void }) {
  const { data, mutate } = usePeople()
  const taken = useSpirits().map((spirit) => spirit.name)
  const taste = tasteStore.use()
  const { toast } = useOverlays()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [at, setAt] = useState(0)
  const [sending, setSending] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Braces matter: newer browsers return a promise from this, and React would call it.
    top.current?.scrollTo(0, 0)
  }, [at])

  const hasTwin = Boolean(data?.people.some((person) => person.origin === 'TWIN') || data?.making.some((person) => person.twin))
  const full = data?.left === 0

  if (!draft) {
    const begin = (twin: boolean) => {
      onPicking(true)
      setDraft({
        twin,
        ...(twin && { role: 'friend', gender: taste?.gender ?? undefined, vibes: VIBES.filter(({ id }) => taste?.vibes.includes(id)).slice(0, MOST.vibes).map(({ id }) => id) }),
      })
    }
    return (
      <>
        <Bar onClose={onClose} />
        <div className="scroll-area -mx-6 flex min-h-0 flex-1 flex-col px-6">
          <div className="mt-auto pt-4">
            <h2 className="text-[2.75rem] leading-[1.02] font-bold tracking-tight text-balance">Imagine someone</h2>
            <p className="mt-3 mb-6 leading-relaxed text-white/85">Make up a new AI character, tap by tap. They get off the bus with a job, friends here and a mind of their own. Only you can see them.</p>
            <div className="space-y-3">
              <Door icon={<UserRoundPlus aria-hidden className="size-7" />} title="A new character" line={full ? 'You’ve made as many as you can keep. Say goodbye to someone in your Profile first.' : 'Pick a look, a job and a temper, and see who turns up.'} disabled={full} onClick={() => begin(false)} />
              <Door icon={<UsersRound aria-hidden className="size-7" />} title="My twin" line={hasTwin ? 'Yours already lives here.' : 'An AI character like you, living here while you’re away.'} disabled={hasTwin} onClick={() => begin(true)} />
            </div>
            <p className="mt-4 text-center text-sm text-white/65">Made-up characters only. Real people can’t be added.</p>
          </div>
        </div>
      </>
    )
  }

  const step = STEPS[at]
  const last = at === STEPS.length - 1
  const ready = step.needs.every((part) => has(draft, part)) && !(step.id === 'look' && draft.hair && hasColour(draft.hair) && !draft.colour)
  const set = (change: Draft) => {
    const next = { ...draft, ...change }
    if (next.gender !== draft.gender || next.roots !== draft.roots) delete next.name
    setDraft(next)
  }
  const single = <K extends keyof Dna>(part: K) => ({ value: draft[part], onPick: (id: Dna[K]) => set({ [part]: id } as Draft) })

  const send = async () => {
    setSending(true)
    try {
      const dna = { details: [], colour: 'black', ...draft }
      const { slug, ...people } = await post<PeopleDto & { slug: string }>(PEOPLE, { dna })
      await mutate(people, { revalidate: false })
      onMade(slug, draft.name!)
    } catch (error) {
      setSending(false)
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    }
  }
  const surprise = () => {
    const { twin, age, gender } = draft
    setDraft({ ...randomDna({ twin, ...(age && { age }), ...(gender && { gender }), ...(twin && { role: 'friend' }) }, Math.random, taken) })
    setAt(STEPS.length - 1)
  }

  return (
    <>
      <Bar onClose={onClose} onBack={() => {
          if (at) return setAt(at - 1)
          onPicking(false)
          setDraft(null)
        }}>
        <button type="button" onClick={surprise} className="flex mr-2 min-h-11 items-center gap-1.5 rounded-full bg-black/50 px-4 font-semibold">
          <Dices aria-hidden className="size-5" /> Surprise me
        </button>
      </Bar>
      <Strand filled={ALL_NEEDS.filter((part) => has(draft, part)).length / ALL_NEEDS.length} />
      <div ref={top} className="scroll-area -mx-6 mt-3 min-h-0 flex-1 px-6">
        <motion.div key={step.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="flex min-h-full flex-col justify-end pb-6">
          <h2 className="text-3xl leading-tight font-bold tracking-tight text-balance">{draft.twin ? step.twin : step.title}</h2>
          {step.id === 'who' && (
            <>
              <Group label="Age" options={AGES} {...single('age')} />
              <Group label={draft.twin ? 'You are' : 'They are'} options={GENDERS} {...single('gender')} />
            </>
          )}
          {step.id === 'look' && (
            <>
              <Group label="Background" options={ROOTS} {...single('roots')} />
              <Group label="Hair" options={HAIR} {...single('hair')} />
              {draft.hair && hasColour(draft.hair) && <Group label="Hair colour" options={COLOURS} {...single('colour')} />}
              <Many label="Details" options={DETAILS} most={MOST.details} value={draft.details ?? []} onPick={(details) => set({ details })} />
              <Group label="Style" options={STYLES} {...single('style')} />
            </>
          )}
          {step.id === 'life' && (
            <>
              <Group label="Works as" options={JOBS} {...single('job')} />
              <Many label="Nature" options={NATURES} most={MOST.natures} value={draft.natures ?? []} onPick={(natures) => set({ natures })} />
              <Group label="Texts like" options={TALKS} {...single('talk')} />
            </>
          )}
          {step.id === 'you' && (
            <>
              {!draft.twin && <Group label="To me they’re" options={ROLES} {...single('role')} />}
              <Many label="Into" options={VIBES} most={MOST.vibes} value={draft.vibes ?? []} onPick={(vibes) => set({ vibes })} />
            </>
          )}
          {step.id === 'name' && <Names key={`${draft.gender}${draft.roots}`} dna={draft as Dna} taken={taken} onPick={(name) => set({ name })} />}
        </motion.div>
      </div>
      <button type="button" disabled={!ready || sending} onClick={last ? send : () => setAt(at + 1)} className="btn btn-lit mt-3 w-full text-lg">
        {!last ? 'Next' : sending ? 'Sending for them…' : draft.twin ? 'Meet my twin' : 'Bring them here'}
      </button>
    </>
  )
}

function Bar({ onClose, onBack, children }: { onClose: () => void; onBack?: () => void; children?: ReactNode }) {
  return (
    <div className="-mx-3 flex min-h-11 items-center">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Back" className="grid size-11 place-items-center rounded-full">
          <ChevronLeft aria-hidden className="size-7" />
        </button>
      )}
      <span className="flex-1" />
      {children}
      <button type="button" onClick={onClose} aria-label="Close" className="mr-2 grid size-11 place-items-center rounded-full bg-black/50">
        <X aria-hidden className="size-6" />
      </button>
    </div>
  )
}

function Door({ icon, title, line, disabled, onClick }: { icon: ReactNode; title: string; line: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex w-full items-center gap-4 rounded-2xl border border-white/20 bg-black/45 p-4 text-left backdrop-blur-md transition enabled:hover:border-lit enabled:hover:bg-black/60 active:scale-[0.98] disabled:opacity-55">
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-lit text-ink">{icon}</span>
      <span>
        <span className="block text-xl leading-tight font-bold">{title}</span>
        <span className="mt-1 block text-[0.9375rem] leading-snug text-white/75">{line}</span>
      </span>
    </button>
  )
}

type Option<T extends string> = { id: T; label: string }

function Group<T extends string>({ label, options, value, onPick, note }: { label: string; options: readonly Option<T>[]; value: T | undefined; onPick: (id: T) => void; note?: string }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2.5 text-sm font-semibold text-muted">{label}</h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Choice key={option.id} on={value === option.id} onClick={() => onPick(option.id)}>
            {option.label}
          </Choice>
        ))}
      </div>
      {note && <p className="mt-2.5 text-sm text-muted">{note}</p>}
    </section>
  )
}

function Many<T extends string>({ label, options, value, most, onPick }: { label: string; options: readonly Option<T>[]; value: T[]; most: number; onPick: (ids: T[]) => void }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2.5 text-sm font-semibold text-muted">
        {label} <span className="font-normal">up to {most}</span>
      </h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(({ id, label: text }) => (
          // One too many lets go of the first.
          <Choice key={id} on={value.includes(id)} onClick={() => onPick(toggle(value, id).slice(-most))}>
            {text}
          </Choice>
        ))}
      </div>
    </section>
  )
}

const SHOWN = 9

function Names({ dna, taken, onPick }: { dna: Dna; taken: readonly string[]; onPick: (name: string) => void }) {
  const free = likelyNames(dna.gender, dna.roots).filter((name) => !taken.includes(name))
  const deal = () => pickSome(free, SHOWN, Math.random)
  const [names, setNames] = useState(() => (dna.name ? [dna.name, ...deal().filter((name) => name !== dna.name)].slice(0, SHOWN) : deal()))
  return (
    <>
      <Group label="Name" options={names.map((name) => ({ id: name, label: name }))} value={dna.name} onPick={onPick} />
      <button type="button" onClick={() => setNames(deal())} className="btn mt-3 -ml-2 px-2 text-muted">
        <RefreshCw aria-hidden className="size-4" /> Other names
      </button>
    </>
  )
}

const WAITS = ['Finding them a place to live', 'Giving them a job and a bad habit', 'Introducing them to the neighbours', 'Taking their picture', 'Getting them off the bus']

/** From the last tap until they are standing there. */
function Arriving({ slug, name, onClose }: { slug: string; name: string; onClose: () => void }) {
  const { data, mutate } = usePeople()
  const spirit = useSpirit(slug)
  const { toast } = useOverlays()
  const progress = data?.making.find((person) => person.slug === slug)
  const again = async () => {
    try {
      await mutate(post<PeopleDto>(`${PEOPLE}/${slug}`), { revalidate: false, populateCache: true })
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    }
  }
  if (progress?.state === 'failed') {
    return (
      <>
        <Bar onClose={onClose} />
        <div className="mt-auto pb-3 text-center">
          <h2 className="text-3xl leading-tight font-bold text-balance">{spirit ? 'The camera jammed' : `${progress.name} missed the bus`}</h2>
          <p className="mt-4 text-muted">{spirit ? `${spirit.name} is fine, and kept the face they had.` : 'Something went wrong on our side.'}</p>
          <button type="button" onClick={again} className="btn btn-lit mt-7 w-full text-lg">
            Try again
          </button>
        </div>
      </>
    )
  }
  if (spirit && !progress) return <Here spirit={spirit} onAgain={again} onClose={onClose} />
  return (
    <>
      <Bar onClose={onClose} />
      <div className="mt-auto pb-3 text-center">
        <Strand filled={1} turning />
        <h2 className="mt-8 text-3xl leading-tight font-bold text-balance">{spirit ? 'One more picture' : `${progress?.name ?? name} is on the way`}</h2>
        <Waits />
        <p className="mt-8 text-sm text-balance text-muted">It takes about half a minute. You can close this: they’ll be on the map when they’re here.</p>
      </div>
    </>
  )
}

function Waits() {
  const [at, setAt] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setAt((current) => Math.min(current + 1, WAITS.length - 1)), 6000)
    return () => clearInterval(timer)
  }, [])
  return (
    <p role="status" className="mt-4 text-lg">
      {WAITS[at]}…
    </p>
  )
}

function Here({ spirit, onAgain, onClose }: { spirit: PublicSpirit; onAgain: () => void; onClose: () => void }) {
  const spark = useSpark()
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0">
      <Image src={spirit.teaserUrl} unoptimized alt={`${spirit.name}’s picture`} fill className="object-cover object-top" />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black from-20% via-black/50 via-45% to-transparent to-70%" />
      <button type="button" onClick={onClose} aria-label="Close" className="glass absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 grid size-11 place-items-center rounded-full">
        <X aria-hidden className="size-6" />
      </button>
      <div className="pad-bottom absolute inset-x-0 bottom-0 px-6">
        <p className="font-semibold text-white/80">{spirit.origin === 'TWIN' ? 'Your twin' : 'Only yours'}</p>
        <h2 className="mt-1 text-3xl leading-tight font-bold">
          {spirit.name} <span className="font-medium text-white/75">{spirit.age}</span>
        </h2>
        <p className="mt-2 text-lg leading-snug">{spirit.tagline}</p>
        <ul aria-label="Vibe" className="mt-3 flex flex-wrap gap-1.5">
          {spirit.vibeTags.map((tag) => (
            <li key={tag} className="rounded-full bg-white/12 px-2.5 py-1 text-[0.8125rem] text-white/90">
              {tag}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => {
            onClose()
            void spark(spirit.slug)
          }}
          className="btn btn-lit mt-6 w-full text-lg"
        >
          Say hi
        </button>
        <button type="button" onClick={onAgain} className="btn mt-1 w-full text-white/80">
          <RefreshCw aria-hidden className="size-4" /> Another face
        </button>
      </div>
    </motion.div>
  )
}

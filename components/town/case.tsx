'use client'

import { NotebookPen, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
import { useEffect, useState, type ReactNode } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { MoreMessages } from '@/components/thread/allowance'
import { Composer } from '@/components/thread/composer'
import { caseSeen } from '@/components/town/case-card'
import { ThoughtLine } from '@/components/town/thinking'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { SupportCard } from '@/components/ui/support-card'
import { ApiFailure, post } from '@/lib/client/api'
import { CASE, ME, useCase, useRefresh, useSpirits } from '@/lib/client/data'
import { markStorySeen } from '@/lib/client/stores'
import { spotOf } from '@/lib/scene'
import { PLACES } from '@/lib/town'
import type { CaseDto, CasePage, CaseReply, MeDto, PublicSpirit } from '@/lib/types'

type Notice = { message: string; support?: boolean; limit?: boolean }

/** Something is missing, four people know something, and one of them did it. Played as scenes: the place, then whoever is being asked, then all four in a row. */
export function Case({ onClose }: { onClose: () => void }) {
  const { data: page, error } = useCase()
  const found = page?.case
  const week = found?.week
  useEffect(() => {
    if (week) markStorySeen(caseSeen(week))
  }, [week])
  return (
    <Dialog label="The Weekly Case" onClose={onClose} size="full" className="overflow-clip bg-black text-white">
      {found ? (
        <Investigation found={found} last={page.last} onClose={onClose} />
      ) : (
        <>
          <div className="grid h-full place-items-center px-8 text-center text-white/70">
            <p role="status">{error ? 'The case didn’t load. Close this and try again.' : page ? 'Something has gone missing. Give it a minute, people are still finding out.' : 'Opening the case…'}</p>
          </div>
          <Top onClose={onClose} />
        </>
      )}
    </Dialog>
  )
}

const QUESTIONS = ['Where were you when it happened?', 'Did you see anything odd?', 'Is there anything you haven’t told me?']

function Investigation({ found, last, onClose }: { found: CaseDto; last: CasePage['last']; onClose: () => void }) {
  const spirits = useSpirits()
  const { mutate } = useRefresh()
  const { open } = useOverlays()
  const person = (slug: string | null) => spirits.find((spirit) => spirit.slug === slug)
  const [who, setWho] = useState(found.suspects[0].who)
  const [asking, setAsking] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [accusing, setAccusing] = useState(false)
  const [begun, setBegun] = useState(found.talk.length > 0)
  const [reading, setReading] = useState(false)
  const { reveal } = found
  const current = person(who)
  const suspect = found.suspects.find((one) => one.who === who)!
  const talk = found.talk.filter((one) => one.who === who)
  const name = current?.name ?? who
  const latest = talk.at(-1)
  const question = QUESTIONS[Math.min(talk.length, QUESTIONS.length - 1)]

  const failed = (failure: unknown) => setNotice({ message: failure instanceof ApiFailure ? failure.message : 'That didn’t go through. Try again.', limit: failure instanceof ApiFailure && failure.code === 'daily_limit' })
  const ask = async (text: string) => {
    if (asking) return
    setNotice(null)
    setAsking(text)
    try {
      const reply = await post<CaseReply>(CASE, { ask: who, text })
      if ('blocked' in reply) {
        setNotice({ message: reply.blocked.message, support: reply.blocked.support })
        if (reply.blocked.locked) await mutate(ME)
        return
      }
      await mutate(CASE, reply.page, { revalidate: false })
      void mutate<MeDto>(ME, (me) => me && { ...me, allowance: reply.allowance }, { revalidate: false })
    } catch (failure) {
      failed(failure)
    } finally {
      setAsking(null)
    }
  }
  const accuse = async (slug: string) => {
    setNotice(null)
    try {
      const page = await post<CasePage>(CASE, { accuse: slug })
      await mutate(CASE, page, { revalidate: false })
      if (!page.case?.reveal) setNotice({ message: `It wasn’t ${person(slug)?.name ?? slug}. You have one more try.` })
    } catch (failure) {
      failed(failure)
    } finally {
      setAccusing(false)
    }
  }

  return (
    <>
      <AnimatePresence initial={false}>
        {reveal ? (
          <Backdrop key="reveal" src={person(reveal.culprit)?.teaserUrl} />
        ) : begun ? (
          <Backdrop key={who} src={current?.teaserUrl} />
        ) : (
          <Backdrop key="place" src={spotOf(found.place).picture} />
        )}
      </AnimatePresence>

      {reveal ? (
        <Reveal reveal={reveal} culprit={person(reveal.culprit)} solvers={found.solvers} />
      ) : begun ? (
        <>
          <div role="group" aria-label="Who to ask" className="pad-top absolute inset-x-0 top-14 flex justify-center gap-2 px-3 lg:inset-x-auto lg:inset-y-0 lg:left-8 lg:flex-col lg:gap-5 lg:pt-0">
            {found.suspects.map(({ who: slug, left }) => {
              const spirit = person(slug)
              const isCleared = found.guesses.some((guess) => guess.who === slug && !guess.right)
              return (
                <button key={slug} type="button" aria-pressed={slug === who} disabled={asking !== null} onClick={() => { setWho(slug); setNotice(null) }} className={`flex flex-1 flex-col items-center gap-1.5 text-center transition-opacity [text-shadow:0_1px_6px_black] lg:flex-none lg:flex-row lg:gap-3 lg:text-left ${slug === who ? '' : 'opacity-65 hover:opacity-100'}`}>
                  {spirit && <span className={`rounded-full border-2 p-0.5 ${slug === who ? 'border-lit' : 'border-transparent'}`}><Avatar spirit={spirit} size={50} className={isCleared ? 'opacity-40' : ''} /></span>}
                  <span className="leading-tight">
                    <span className="block font-bold">{spirit?.name ?? slug}</span>
                    <span className="text-xs text-white/75">{isCleared ? 'Not them' : left ? `${left} more to say` : 'Has told you all'}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] lg:pb-8">
            <div className="pointer-events-auto w-full max-w-3xl">
              <div role="log" aria-label={`Talking to ${name}`} className="scroll-area flex max-h-[42dvh] flex-col items-center text-center">
                {asking ? (
                  <>
                    <p className="text-white/70">“{asking}”</p>
                    <p role="status" className="mt-3 animate-pulse text-xl font-semibold">{name} is thinking…</p>
                  </>
                ) : latest ? (
                  <motion.div key={latest.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="flex flex-col items-center">
                    <p className="text-white/65 [text-shadow:0_1px_8px_black]">“{latest.text}”</p>
                    <p className={`mt-3 leading-snug font-semibold text-balance break-words [text-shadow:0_2px_16px_black] ${latest.answer.length > 170 ? 'text-lg lg:text-2xl' : 'text-xl lg:text-3xl'}`}>{latest.answer}</p>
                    {latest.note && (
                      <motion.button type="button" onClick={() => setReading(true)} aria-label="Written in your notebook" initial={{ opacity: 0, y: 26, rotate: 5 }} animate={{ opacity: 1, y: 0, rotate: -1.2 }} transition={{ delay: 0.7, type: 'spring', stiffness: 260, damping: 20 }} className="paper mt-4 max-w-md px-5 py-2.5 text-left text-lg leading-tight shadow-2xl">
                        {latest.note}
                      </motion.button>
                    )}
                    <div className="mt-3 [&_button]:mb-0 [&_button]:justify-center"><ThoughtLine about={{ question: latest.id }} onOpen={() => open({ kind: 'thinking' })} /></div>
                  </motion.div>
                ) : (
                  <p className="text-xl font-semibold [text-shadow:0_2px_16px_black] lg:text-3xl">{name} is waiting for you to say something.</p>
                )}
              </div>
              {notice?.support ? <SupportCard message={notice.message} /> : notice && (
                <div role="alert" className="mt-3 rounded-xl bg-black/70 px-4 py-3 text-center">
                  <p>{notice.message}</p>
                  {notice.limit && <MoreMessages onBought={() => setNotice(null)} />}
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {suspect.left > 0 && (
                  <button type="button" disabled={asking !== null} onClick={() => void ask(question)} className="min-h-11 rounded-full border border-white/35 bg-black/45 px-5 font-semibold backdrop-blur-md transition-colors hover:border-lit hover:text-lit disabled:opacity-40">
                    {question}
                  </button>
                )}
                <button type="button" disabled={asking !== null} onClick={() => setAccusing(true)} className="btn btn-lit min-h-11 rounded-full px-6 disabled:opacity-40">Accuse</button>
              </div>
              <div className="mt-2.5"><Composer key={who} bare name={name} busy={asking !== null} focusSignal={0} onSend={(text) => void ask(text)} /></div>
            </div>
          </div>
        </>
      ) : (
        <Opening found={found} onStart={() => setBegun(true)} />
      )}

      <Top onClose={onClose}>
        <button type="button" onClick={() => setReading(true)} aria-label="Notebook" className="flex min-h-11 items-center gap-2 rounded-full bg-black/50 px-4 font-semibold backdrop-blur-md">
          <NotebookPen aria-hidden className="size-5 text-lit" /> {found.notebook.length} {found.notebook.length === 1 ? 'clue' : 'clues'}
        </button>
      </Top>

      <AnimatePresence>
        {accusing && !reveal && <LineUp key="lineup" found={found} person={person} onPick={(slug) => void accuse(slug)} onBack={() => setAccusing(false)} />}
        {reading && <Notebook key="notebook" found={found} last={last} person={person} onClose={() => setReading(false)} />}
      </AnimatePresence>
    </>
  )
}

type Person = (slug: string | null) => PublicSpirit | undefined

function Top({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  return (
    <div className="pad-top pointer-events-none absolute inset-x-0 top-0 flex items-center justify-end gap-2 px-3 lg:px-6 [&>*]:pointer-events-auto">
      {children}
      <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full bg-black/50 backdrop-blur-md">
        <X aria-hidden className="size-6" />
      </button>
    </div>
  )
}

/** An upright picture as a whole screen. On a wide one it stands in the middle and melts into itself, out of focus. */
function Backdrop({ src }: { src?: string }) {
  if (!src) return null
  return (
    <motion.div aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
      <Image src={src} unoptimized={isPrivate(src)} alt="" fill sizes="50vw" className="hidden scale-110 object-cover opacity-75 blur-2xl lg:block" />
      <div className="absolute inset-0 overflow-hidden lg:mx-auto lg:w-[max(46vw,34rem)] lg:[mask-image:linear-gradient(to_right,transparent,black_22%,black_78%,transparent)]">
        <Image src={src} unoptimized={isPrivate(src)} alt="" fill preload sizes="(max-width: 1023px) 100vw, 60vw" className="camera-in object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 via-35% to-black/15" />
    </motion.div>
  )
}

/** What happened, told a sentence at a time. */
function Opening({ found, onStart }: { found: CaseDto; onStart: () => void }) {
  const sentences = found.brief.match(/[^.!?]+[.!?]+["”’]?\s*|[^.!?]+$/g) ?? [found.brief]
  return (
    <div className="scroll-area absolute inset-0 flex flex-col px-7 pt-24 pb-[calc(env(safe-area-inset-bottom)+1.75rem)] lg:pb-12">
      <div className="mx-auto mt-auto max-w-3xl text-center [text-shadow:0_2px_18px_black]">
        <p className="font-semibold text-lit">The Weekly Case</p>
        <h2 className="mt-2 text-[2.6rem] leading-[1.05] font-bold tracking-tight text-balance lg:text-7xl">{found.title}</h2>
        <p className="mt-6 text-lg leading-relaxed text-pretty lg:text-2xl lg:leading-relaxed">
          {sentences.map((sentence, index) => (
            <span key={index} className="said" style={{ animationDelay: `${700 + index * 1100}ms` }}>{sentence}</span>
          ))}
        </p>
        <p className="mt-4 text-white/70">It was last seen at {PLACES[found.place].name}. Four people know something, and the one who did it is lying about where they were.</p>
        <button type="button" onClick={onStart} className="btn btn-lit mt-7 min-h-13 rounded-full px-10 text-lg">Start asking</button>
      </div>
    </div>
  )
}

/** Focus without scrolling to it: it is still on its way in. */
const focusStill = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true })

/** Paper, in handwriting: the clues, and under them everything that was said. */
function Notebook({ found, last, person, onClose }: { found: CaseDto; last: CasePage['last']; person: Person; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-10 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.section
        aria-label="Notebook"
        onClick={(event) => event.stopPropagation()}
        initial={{ y: '100%', rotate: 4 }}
        animate={{ y: 0, rotate: 0 }}
        exit={{ y: '100%', rotate: 4 }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
        className="paper absolute inset-x-3 top-[max(1.5rem,env(safe-area-inset-top))] bottom-0 mx-auto flex max-w-xl flex-col shadow-2xl lg:top-14"
      >
        <header className="flex items-center justify-between px-7 pt-5 pb-1">
          <h3 className="text-3xl leading-tight font-bold">{found.title}</h3>
          <button type="button" ref={focusStill} onClick={onClose} aria-label="Close the notebook" className="-mr-3 grid size-11 shrink-0 place-items-center rounded-full"><X aria-hidden className="size-6" /></button>
        </header>
        <div className="scroll-area flex-1 px-7 pb-10 text-[1.4rem] leading-7">
          <ol>
            {found.notebook.map(({ from, text }, index) => (
              <li key={index} className="py-2.5">
                <span className="block text-[1.1rem] leading-6 text-[#9a4a2c]">{from ? person(from)?.name ?? from : 'Found there'}</span>
                {text}
              </li>
            ))}
          </ol>
          {found.talk.length > 0 && (
            <>
              <h4 className="mt-6 text-2xl font-bold">What was said</h4>
              <ol>
                {found.talk.map(({ id, who, text, answer }) => (
                  <li key={id} className="py-2.5"><span className="block text-black/55">“{text}”</span><span className="font-bold">{person(who)?.name ?? who}:</span> {answer}</li>
                ))}
              </ol>
            </>
          )}
          {last && <p className="mt-6 border-t border-black/25 pt-4"><span className="font-bold">Last week, {last.title}:</span> it was {person(last.culprit)?.name ?? last.culprit}. {last.truth}</p>}
        </div>
      </motion.section>
    </motion.div>
  )
}

/** All four, side by side. */
function LineUp({ found, person, onPick, onBack }: { found: CaseDto; person: Person; onPick: (slug: string) => void; onBack: () => void }) {
  return (
    <motion.section aria-label="Who did it?" className="absolute inset-0 z-10 flex flex-col bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="pad-top px-5 pb-4 text-center lg:pb-6">
        <h3 className="mt-2 text-4xl font-bold tracking-tight lg:text-6xl">Who did it?</h3>
        <p className="mt-1.5 text-white/70">{found.guessesLeft === 2 ? 'You get two tries.' : 'This is your last try.'}</p>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-1 lg:grid-cols-4 lg:grid-rows-1">
        {found.suspects.map(({ who }, index) => {
          const spirit = person(who)
          const name = spirit?.name ?? who
          const isCleared = found.guesses.some((guess) => guess.who === who)
          const face = spirit && <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="(max-width: 1023px) 50vw, 25vw" className={`object-cover object-top transition duration-500 ${isCleared ? 'opacity-25 grayscale' : 'brightness-75 group-hover:scale-105 group-hover:brightness-110 group-focus-visible:brightness-110'}`} />
          const label = <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black to-transparent pt-16 pb-5 text-center text-2xl font-bold lg:text-3xl">{isCleared ? `Not ${name}` : name}</span>
          return (
            <motion.div key={who} className="relative min-h-0 overflow-hidden" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.12, duration: 0.5 }}>
              {isCleared ? <>{face}{label}</> : <button type="button" onClick={() => onPick(who)} aria-label={`It was ${name}`} className="group absolute inset-0">{face}{label}</button>}
            </motion.div>
          )
        })}
      </div>
      <button type="button" onClick={onBack} className="min-h-14 pb-[env(safe-area-inset-bottom)] font-semibold text-white/75 hover:text-white">Keep asking around</button>
    </motion.section>
  )
}

function Reveal({ reveal, culprit, solvers }: { reveal: NonNullable<CaseDto['reveal']>; culprit?: PublicSpirit; solvers: number }) {
  return (
    <section aria-label="The answer" className="scroll-area absolute inset-0 flex flex-col px-7 pt-24 pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:pb-14">
      <motion.div className="mx-auto mt-auto max-w-3xl text-center [text-shadow:0_2px_18px_black]" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.8 }}>
        <p className="font-semibold text-lit">{reveal.solved ? 'You solved it' : 'You ran out of tries'}</p>
        <p className="mt-1 text-5xl leading-tight font-bold tracking-tight lg:text-7xl">It was {culprit?.name ?? reveal.culprit}.</p>
        <p className="mt-5 text-lg leading-relaxed text-pretty lg:text-2xl lg:leading-relaxed">{reveal.truth}</p>
        <p className="mt-5 text-sm text-white/65">{solvers === 0 ? 'Nobody has solved it yet.' : solvers === 1 ? 'One person has solved it.' : `${solvers} people have solved it.`} A new case opens on Monday.</p>
      </motion.div>
    </section>
  )
}

'use client'

import { Check, NotebookPen, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { MoreMessages } from '@/components/thread/allowance'
import { Composer } from '@/components/thread/composer'
import { caseSeen } from '@/components/town/case-card'
import { ThoughtLine } from '@/components/town/thinking'
import { Avatar } from '@/components/ui/avatar'
import { SupportCard } from '@/components/ui/support-card'
import { ApiFailure, post } from '@/lib/client/api'
import { CASE, ME, useCase, useRefresh, useSpirits } from '@/lib/client/data'
import { markStorySeen } from '@/lib/client/stores'
import { PLACES } from '@/lib/town'
import type { CaseDto, CasePage, CaseReply, MeDto, PublicSpirit } from '@/lib/types'

type Notice = { message: string; support?: boolean; limit?: boolean }

/** Something is missing, four people know something, and one of them did it. */
export function Case({ onClose }: { onClose: () => void }) {
  const { data: page, error } = useCase()
  const found = page?.case
  const week = found?.week
  useEffect(() => {
    if (week) markStorySeen(caseSeen(week))
  }, [week])
  return (
    <Dialog label="The Weekly Case" onClose={onClose} size="stage" className="bg-ink">
      <div className="pad-top flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-line px-5 pt-2 pb-3 lg:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted">The Weekly Case</p>
            <h2 className="truncate text-xl leading-tight font-bold">{found?.title ?? 'This week'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        {found ? (
          <Investigation found={found} last={page.last} />
        ) : (
          <div className="grid flex-1 place-items-center px-8 text-center text-muted">
            <p role="status">{error ? 'The case didn’t load. Close this and try again.' : page ? 'Something has gone missing. Give it a minute, people are still finding out.' : 'Opening the case…'}</p>
          </div>
        )}
      </div>
    </Dialog>
  )
}

const QUESTIONS = ['Where were you when it happened?', 'Did you see anything odd?', 'Is there anything you haven’t told me?']

function Investigation({ found, last }: { found: CaseDto; last: CasePage['last'] }) {
  const spirits = useSpirits()
  const { mutate } = useRefresh()
  const { open } = useOverlays()
  const person = (slug: string | null) => spirits.find((spirit) => spirit.slug === slug)
  const [who, setWho] = useState(found.suspects[0].who)
  const [asking, setAsking] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [accusing, setAccusing] = useState(false)
  const { reveal } = found
  const current = person(who)
  const suspect = found.suspects.find((one) => one.who === who)!
  const talk = found.talk.filter((one) => one.who === who)
  const name = current?.name ?? who

  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'nearest' })
  }, [talk.length, asking, who])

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
    <div className="scroll-area flex-1 lg:grid lg:grid-cols-[22rem_1fr] lg:overflow-hidden">
      <div className="px-5 py-5 lg:h-full lg:overflow-y-auto lg:border-r lg:border-line lg:px-6">
        {reveal && <Reveal reveal={reveal} culprit={person(reveal.culprit)} solvers={found.solvers} />}
        <p className="leading-relaxed">{found.brief}</p>
        <p className="mt-2 text-sm text-muted">Last seen at {PLACES[found.place].name}. One of the four did it, and that one is lying about where they were.</p>
        <section aria-label="Notebook" className="mt-6">
          <h3 className="flex items-center gap-2 font-bold">
            <NotebookPen aria-hidden className="size-4 text-lit" /> Notebook
          </h3>
          <ol className="mt-2 divide-y divide-line">
            {found.notebook.map(({ from, text }, index) => (
              <li key={index} className="py-2.5 leading-snug">
                <span className="block text-sm text-muted">{from ? `From ${person(from)?.name ?? from}` : 'Found there'}</span>
                {text}
              </li>
            ))}
          </ol>
        </section>
        {last && (
          <section className="mt-6 border-t border-line pt-4 text-sm">
            <h3 className="font-bold">Last week: {last.title}</h3>
            <p className="mt-1 leading-relaxed text-muted">It was {person(last.culprit)?.name ?? last.culprit}. {last.truth}</p>
          </section>
        )}
      </div>

      <div className="flex min-h-0 flex-col border-t border-line lg:h-full lg:border-t-0">
        <div role="group" aria-label="Who to ask" className="grid grid-cols-4 gap-2 px-4 pt-4 lg:px-6">
          {found.suspects.map(({ who: slug, left }) => {
            const spirit = person(slug)
            const isCleared = found.guesses.some((guess) => guess.who === slug && !guess.right)
            return (
              <button key={slug} type="button" aria-pressed={slug === who} onClick={() => setWho(slug)} className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-center transition-colors ${slug === who ? 'border-lit bg-lit/12' : 'border-line hover:bg-white/[0.05]'}`}>
                {spirit && <Avatar spirit={spirit} size={52} className={isCleared ? 'opacity-40' : ''} />}
                <span className="font-semibold">{spirit?.name ?? slug}</span>
                <span className="text-xs text-muted">{isCleared ? 'Not them' : left ? `${left} more to say` : 'Has told you all'}</span>
              </button>
            )
          })}
        </div>

        <div role="log" aria-label={`Talking to ${name}`} className="space-y-4 px-4 py-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-6">
          {!talk.length && !asking && <p className="text-muted">You haven’t asked {name} anything yet.</p>}
          {talk.map(({ id, text, answer, note }) => (
            <div key={id} className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-you px-3.5 py-2 leading-snug break-words text-ink">{text}</p>
              <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-raised px-3.5 py-2 leading-snug break-words">{answer}</p>
              {note && <p className="flex items-center gap-1.5 text-sm text-lit"><Check aria-hidden className="size-4" /> Written in your notebook</p>}
              <ThoughtLine about={{ question: id }} onOpen={() => open({ kind: 'thinking' })} />
            </div>
          ))}
          {asking && (
            <div className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-you px-3.5 py-2 leading-snug break-words text-ink">{asking}</p>
              <p role="status" className="animate-pulse text-sm text-muted">{name} is thinking…</p>
            </div>
          )}
          {notice?.support ? <SupportCard message={notice.message} /> : notice && (
            <div role="alert" className="text-sm">
              <p>{notice.message}</p>
              {notice.limit && <MoreMessages onBought={() => setNotice(null)} />}
            </div>
          )}
          <div ref={end} />
        </div>

        {!reveal && (
          <footer className="sticky bottom-0 border-t border-line bg-ink lg:static">
            {accusing ? (
              <section aria-label="Who did it?" className="px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] lg:px-6">
                <p className="font-bold">Who did it?</p>
                <p className="text-sm text-muted">{found.guessesLeft === 2 ? 'You get two tries.' : 'This is your last try.'}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  {found.suspects.filter((one) => !found.guesses.some((guess) => guess.who === one.who)).map(({ who: slug }) => (
                    <button key={slug} type="button" onClick={() => void accuse(slug)} className="btn btn-lit">It was {person(slug)?.name ?? slug}</button>
                  ))}
                </div>
                <button type="button" onClick={() => setAccusing(false)} className="btn mt-1 w-full text-muted">Keep asking around</button>
              </section>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 px-4 py-3 lg:px-6">
                  {suspect.left > 0 && (
                    <button type="button" disabled={asking !== null} onClick={() => void ask(QUESTIONS[Math.min(talk.length, QUESTIONS.length - 1)])} className="btn btn-quiet min-h-10 text-sm">
                      {QUESTIONS[Math.min(talk.length, QUESTIONS.length - 1)]}
                    </button>
                  )}
                  <button type="button" onClick={() => setAccusing(true)} className="btn btn-lit ml-auto min-h-10 text-sm">Accuse</button>
                </div>
                <Composer key={who} name={name} busy={asking !== null} focusSignal={0} onSend={(text) => void ask(text)} />
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  )
}

function Reveal({ reveal, culprit, solvers }: { reveal: NonNullable<CaseDto['reveal']>; culprit?: PublicSpirit; solvers: number }) {
  const top = useRef<HTMLElement>(null)
  // On a phone it is above whatever they were reading.
  useEffect(() => {
    void top.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <section ref={top} aria-label="The answer" className="mb-6 rounded-xl border border-lit/50 bg-lit/10 p-4">
      <div className="flex items-center gap-3">
        {culprit && <Avatar spirit={culprit} size={52} />}
        <p className="leading-snug">
          <span className="block text-sm text-muted">{reveal.solved ? 'You solved it' : 'You ran out of tries'}</span>
          <span className="text-lg font-bold">It was {culprit?.name ?? reveal.culprit}.</span>
        </p>
      </div>
      <p className="mt-3 leading-relaxed">{reveal.truth}</p>
      <p className="mt-3 text-sm text-muted">{solvers === 0 ? 'Nobody has solved it yet.' : solvers === 1 ? 'One person has solved it.' : `${solvers} people have solved it.`} A new case opens on Monday.</p>
    </section>
  )
}

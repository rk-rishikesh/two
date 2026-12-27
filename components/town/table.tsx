'use client'

import { PencilLine } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Dialog, useOverlays } from '@/components/overlays'
import { Stage } from '@/components/town/stage'
import { MoreMessages, RunningLow } from '@/components/thread/allowance'
import { Composer } from '@/components/thread/composer'
import { SupportCard } from '@/components/ui/support-card'
import { ApiFailure, post } from '@/lib/client/api'
import { INBOX, ME, threadKey, useBonds, useMe, useRefresh, useSpirits, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { reached } from '@/lib/friendship'
import { listOf } from '@/lib/list-of'
import { spotOf } from '@/lib/scene'
import type { MeDto, PublicSpirit, TableDto, TableReply } from '@/lib/types'

export type Seat = { scene: string } | { plan: string } | /** Going along with one person, from a chat. */ { with: string }
type Notice = { message: string; support?: boolean; /** What to say again. */ held?: string; limit?: boolean }

/** Being somewhere with residents. They talk to the user and to each other, and things happen. */
export function Table({ seat, onClose }: { seat: Seat; onClose: () => void }) {
  const spirits = useSpirits()
  const { refresh } = useTown()
  const { data: me } = useMe()
  const { mutate: put } = useRefresh()
  const { toast } = useOverlays()
  // Kept by SWR, so opening it twice at once is still sitting down once.
  const { data: table, error, mutate } = useSWR<TableDto, Error>(['table', Object.values(seat)[0]], () => post<TableDto>('/api/table', seat), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  })
  const [at, setAt] = useState(0)
  const [saying, setSaying] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [writing, setWriting] = useState(false)

  const [opened, setOpened] = useState<string | null>(null)
  if (table && opened !== table.id) {
    setOpened(table.id)
    // Someone who comes back picks up where it was.
    setAt(table.fresh ? 0 : Math.max(0, table.lines.length - 1))
  }

  // The chat goes on from the last thing said here.
  const chat = 'with' in seat ? threadKey(seat.with) : null
  const latestPut = useRef(put)
  useEffect(() => {
    latestPut.current = put
  })
  useEffect(() => {
    if (opened && chat) void latestPut.current(chat)
  }, [opened, chat])

  // The map and Murmur know they have been here.
  const latestRefresh = useRef(refresh)
  useEffect(() => {
    latestRefresh.current = refresh
  })
  useEffect(() => () => void latestRefresh.current(), [])

  if (error || !table) {
    return (
      <Dialog label="On your way" onClose={onClose} size="full" className="bg-ink">
        <div className="flex h-full flex-col items-center justify-center px-8 text-center">
          {error ? (
            <>
              <p className="text-lg font-semibold text-balance">{error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'}</p>
              <button type="button" onClick={onClose} className="btn btn-plain mt-5">
                Go back
              </button>
            </>
          ) : (
            <p role="status" className="animate-pulse text-xl font-bold">
              On your way…
            </p>
          )}
        </div>
      </Dialog>
    )
  }

  const { lines } = table
  const cast = table.who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  const names = cast.map(({ name }) => name)

  const say = async (text: string) => {
    if (saying) return
    setNotice(null)
    setWriting(false)
    setSaying(text)
    try {
      const reply = await post<TableReply>(`/api/table/${table.id}`, { text })
      if ('blocked' in reply) {
        setNotice({ message: reply.blocked.message, support: reply.blocked.support })
        if (reply.blocked.locked) await put(ME)
        return
      }
      // Theirs has been seen already, so it goes on with what comes of it.
      setAt(lines.length + 1)
      await mutate({ ...table, fresh: false, place: reply.place, choices: reply.choices, over: reply.over, lines: [...lines, ...reply.lines] }, { revalidate: false })
      void put<MeDto>(ME, (current) => current && { ...current, allowance: reply.allowance }, { revalidate: false })
      for (const { slug, level } of reply.closer) toast(reached(level, cast.find((spirit) => spirit.slug === slug)?.name ?? 'Someone'))
      if (reply.closer.length) void put(INBOX)
    } catch (failure) {
      const known = failure instanceof ApiFailure ? failure : null
      setNotice({ message: known?.message ?? 'That didn’t go through. Try again.', held: known?.code === 'table_closed' ? undefined : text, limit: known?.code === 'daily_limit' })
    } finally {
      setSaying(null)
    }
  }

  const choices = table.choices.length ? table.choices : ['What’s going on?', ...names.map((name) => (names.length > 1 ? `I’m with ${name} on this` : `Sit down next to ${name}`)), 'What should we do now?'].slice(0, 2)
  // Just the two of them: it plays, and then they talk, which is what the chat is for.
  const solo = chat !== null && names.length === 1
  return (
    <Stage
      label={`At ${spotOf(table.place, names[0]).name}`}
      place={table.place}
      cast={cast}
      subtitle={`With ${listOf(names)} · AI characters`}
      before={table.before}
      beats={saying ? [...lines, { who: null, text: saying }] : lines}
      at={saying ? lines.length : at}
      onNext={() => setAt((current) => Math.min(lines.length - 1, current + 1))}
      waiting={saying !== null}
      onClose={onClose}
      closeLabel={chat ? 'Back to the chat' : undefined}
    >
      {notice?.support ? (
        <SupportCard message={notice.message} />
      ) : (
        notice && (
          <div role="alert" className="pb-3 text-center text-sm text-balance text-muted">
            <p>{notice.message}</p>
            {notice.limit ? (
              <MoreMessages onBought={() => notice.held && void say(notice.held)} />
            ) : (
              notice.held && (
                <button type="button" onClick={() => void say(notice.held!)} className="btn btn-quiet mt-3 min-h-10 text-sm">
                  Try again
                </button>
              )
            )}
          </div>
        )
      )}
      {solo ? (
        <button type="button" onClick={onClose} className="btn btn-plain mt-2 w-full">
          Keep talking
        </button>
      ) : leaving || table.over ? (
        <Goodbye cast={cast} over={table.over} onStay={() => setLeaving(false)} onClose={onClose} />
      ) : (
        <>
          <RunningLow allowance={me?.allowance} />
          {writing ? (
            <div>
              <Composer bare hint="What do you say?" name={listOf(names)} busy={saying !== null} focusSignal={1} onSend={(text) => void say(text)} />
            </div>
          ) : (
            <>
            <ul aria-label="What do you do?" className="flex flex-col gap-3 lg:flex-row lg:gap-4">
              {choices.map((choice) => (
                <li key={choice} className="flex lg:flex-1">
                  <button type="button" onClick={() => void say(choice)} className="min-h-14 w-full rounded-[1.75rem] border border-white/25 bg-white/10 px-6 py-3.5 text-center leading-snug font-semibold text-balance lg:min-h-16 lg:px-8 lg:text-lg backdrop-blur-md transition-colors hover:border-lit hover:text-lit active:bg-white/20">
                    {choice}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-center gap-3 lg:mt-6">
                <button type="button" onClick={() => setWriting(true)} className="flex min-h-11 items-center gap-2 rounded-full px-5 text-white/75 transition-colors hover:bg-white/10 hover:text-white">
                  <PencilLine aria-hidden className="size-4" /> Something else
                </button>
                <button type="button" onClick={() => (lines.some(({ who }) => who === null) ? setLeaving(true) : onClose())} className="min-h-11 rounded-full px-5 text-white/75 transition-colors hover:bg-white/10 hover:text-white">
                  Leave
                </button>
            </div>
            </>
          )}
        </>
      )}
    </Stage>
  )
}

/** They remember it, so the next thing to do is go and talk to one of them. */
function Goodbye({ cast, over, onStay, onClose }: { cast: PublicSpirit[]; over: boolean; onStay: () => void; onClose: () => void }) {
  const bonds = useBonds()
  const spark = useSpark()
  const router = useRouter()
  return (
    <section aria-label="Leaving" className="border-t border-line pt-4">
      <p className="text-center font-semibold text-balance">{listOf(cast.map(({ name }) => name))} will remember this.</p>
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        {cast.map(({ slug, name }) => (
          <button
            key={slug}
            type="button"
            onClick={() => {
              onClose()
              if (bonds.has(slug)) router.push(`/inbox/${slug}`)
              else void spark(slug)
            }}
            className="btn btn-plain min-w-[40%] flex-1"
          >
            {bonds.has(slug) ? `Chat with ${name}` : `Meet ${name}`}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2.5">
        {!over && (
          <button type="button" onClick={onStay} className="btn flex-1 text-muted">
            Stay a bit
          </button>
        )}
        <button type="button" onClick={onClose} className="btn flex-1 text-muted">
          Back to town
        </button>
      </div>
    </section>
  )
}

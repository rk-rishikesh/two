'use client'

import { ChevronLeft, Footprints, GalleryVerticalEnd, Mic, MoonStar } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import { RoomBehind } from '@/components/dock'
import { useOverlays } from '@/components/overlays'
import { acted } from '@/components/thread/acted'
import { Bubble, TextBubble, Turn } from '@/components/thread/bubbles'
import { CardSpread } from '@/components/thread/cards'
import { Composer } from '@/components/thread/composer'
import { Quiet, VoiceLine } from '@/components/thread/message'
import { GoAlong } from '@/components/thread/go-along'
import { Moves, useMoment, useTable } from '@/components/thread/moves'
import { MoreMessages, RunningLow } from '@/components/thread/allowance'
import { Photo, PictureOffer } from '@/components/thread/photo'
import { Reveal } from '@/components/thread/reveal'
import { Setting, useWhereabouts } from '@/components/thread/setting'
import { Texts } from '@/components/thread/texts'
import { useChat } from '@/components/thread/use-chat'
import { Introduced } from '@/components/thread/introduced'
import { StreakBadge } from '@/components/ui/status'
import { SupportCard } from '@/components/ui/support-card'
import { ApiFailure, post } from '@/lib/client/api'
import { awaitingReply, INBOX, useMe, useNight, usePeople, useSpirit, useThread, VAULT } from '@/lib/client/data'
import { onIntent, takeIntent } from '@/lib/client/intents'
import { adultStore } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { homeOf, isNightfolk, NIGHT_SPOTS } from '@/lib/after-dark'
import { deckOf } from '@/lib/cards'
import { LEVELS } from '@/lib/friendship'
import type { Reaction } from '@/lib/reactions'
import { spotOf } from '@/lib/scene'
import { PLACES } from '@/lib/town'
import type { MessageDto, PublicSpirit } from '@/lib/types'

const PATIENCE_MS = 25_000

/** How often they add one more text when the user is quiet, and after how long. */
const MORE_CHANCE = 0.4
const MORE_AFTER_MS = [9_000, 20_000] as const

export function Thread({ slug }: { slug: string }) {
  const spirit = useSpirit(slug)
  const { data, error } = usePeople()
  const night = useNight(isNightfolk(slug))
  const isAdult = adultStore.use() === 'yes'
  const now = useNow()
  // One of their own people, who are not in the page yet.
  if (!spirit && !data && !error) return null
  if (!spirit && isNightfolk(slug) && (!now || (isAdult && !night.data && !night.error))) return null
  if (!spirit) return <Missing title="Nobody by that name" />
  return <Conversation spirit={spirit} />
}

function Conversation({ spirit }: { spirit: PublicSpirit }) {
  const { slug, name } = spirit
  const chat = useChat(slug, name)
  const { data: thread, error, mutate: refresh } = useThread(slug, chat.busy)
  const spot = homeOf(spirit)
  const night = spot && NIGHT_SPOTS[spot]
  // Nobody lays cards on a date.
  const deck = night ? undefined : deckOf(spirit.deck)
  const format = night ? 'NIGHT' : spirit.format
  const { mutate } = useSWRConfig()
  const { data: me } = useMe()
  const { open, toast } = useOverlays()
  const now = useNow()
  const here = useWhereabouts(spirit)
  const [focusSignal, setFocusSignal] = useState(0)
  const messages = thread?.messages

  // ---- reading
  useEffect(() => {
    if (!messages) return
    const unread = messages.filter((message) => message.role === 'spirit' && message.kind === 'text' && !message.opened)
    if (unread.length) {
      post(`/api/matches/${slug}/seen`, { ids: unread.map((message) => message.id) }).then(
        () => mutate(INBOX),
        () => {},
      )
    }
  }, [messages, slug, mutate])

  const { leave } = chat
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  const depart = useEffectEvent(() => {
    leave()
  })
  useEffect(() => {
    // Next hides routes instead of unmounting them, and React runs effects twice in development.
    // Waiting a beat tells a real exit from both.
    clearTimeout(leaving.current)
    const timer = leaving
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh()
    }
    window.addEventListener('pageshow', onShow)
    return () => {
        window.removeEventListener('pageshow', onShow)
      timer.current = setTimeout(() => depart(), 60)
    }
  }, [slug, refresh])

  // ---- work handed over from a story, the camera sheet or a snap reply
  const { send } = chat
  const loaded = thread !== undefined
  useEffect(() => {
    if (!loaded) return
    const pick = () => {
      const intent = takeIntent(slug)
      if (!intent) return
      if (intent.send) void send(intent.send)
      else setFocusSignal((count) => count + 1)
    }
    pick()
    return onIntent(pick)
  }, [loaded, slug, send])

  // The finished reply can reach the cache some other way first. Then there is nothing left to type.
  const { final, settle } = chat
  const landed = final !== null && (messages?.some((message) => message.id === final.id) ?? false)
  useEffect(() => {
    if (landed) settle()
  }, [landed, settle])

  // ---- staying at the bottom
  const list = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  // Turning cards over makes the page longer without adding a message.
  const latest = messages?.at(-1)
  const tail = `${messages?.length}:${messages?.filter((message) => message.opened).length}:${chat.busy}:${chat.reply.length}:${chat.outgoing.length}:${chat.notice?.message}:${thread?.introduction}`
  const stick = useCallback(() => {
    const element = list.current
    if (element && pinned.current) element.scrollTop = element.scrollHeight
  }, [])
  useLayoutEffect(stick, [tail, stick])

  // ---- on a date: something to do, when there is something to do
  const coming = chat.final ?? (chat.busy ? null : latest)
  const moment = useMoment(slug, night && coming?.role === 'spirit' ? coming.id : null)
  const table = useTable(slug, (line) => {
    pinned.current = true
    void send({ text: line, kind: 'text' })
  })
  const listening = night !== null && !chat.busy && !chat.notice && latest?.role === 'spirit' ? latest.id : null
  useLayoutEffect(stick, [listening, moment, stick])

  // ---- one more text when the user is quiet
  const drafting = useRef(false)
  const plans = useRef(new Map<string, number | null>())
  const { more } = chat
  // On a date it is the user's turn, for as long as they like.
  const couldAdd = me?.ai === 'live' && format === 'MESSENGER' && !chat.busy && !chat.notice && !thread?.introduction && latest?.role === 'spirit' && latest.kind === 'text' && !latest.go && !latest.scene && messages?.at(-2)?.role === 'user'
  const following = couldAdd ? latest.id : null
  const followingAt = couldAdd ? latest.createdAt : null
  useEffect(() => {
    if (!following || !followingAt) return
    // Decided once for each text, and only for one that has just come in.
    if (!plans.current.has(following)) {
      const [least, most] = MORE_AFTER_MS
      const adds = Date.now() - Date.parse(followingAt) < most && Math.random() < MORE_CHANCE
      plans.current.set(following, adds ? Date.now() + least + Math.random() * (most - least) : null)
    }
    const at = plans.current.get(following)
    if (!at) return
    const timer = setTimeout(() => {
      plans.current.set(following, null)
      if (document.visibilityState === 'visible' && !drafting.current) void more()
    }, Math.max(0, at - Date.now()))
    return () => clearTimeout(timer)
  }, [following, followingAt, more])

  const save = useCallback(
    async (message: MessageDto, saved: boolean) => {
      const put = (value: boolean) =>
        refresh(
          (current) =>
            current && {
              ...current,
              loreCount: current.loreCount + (value ? 1 : -1),
              messages: current.messages.map((item) => (item.id === message.id ? { ...item, saved: value } : item)),
            },
          { revalidate: false },
        )
      await put(saved)
      try {
        await post(`/api/messages/${message.id}/lore`, { saved })
        toast(saved ? `Saved to Lore. ${name} will remember` : `${name} will let that go`)
        await mutate(VAULT)
      } catch (failure) {
        await put(!saved)
        toast(failure instanceof ApiFailure ? failure.message : 'That didn’t save. Try again.')
      }
    },
    [refresh, mutate, name, toast],
  )

  const patch = (id: string, change: Partial<MessageDto>) =>
    refresh((current) => current && { ...current, messages: current.messages.map((item) => (item.id === id ? { ...item, ...change } : item)) }, { revalidate: false })

  const react = async (message: MessageDto, reaction: Reaction | null) => {
    await patch(message.id, { reaction })
    try {
      await post(`/api/messages/${message.id}/reaction`, { reaction })
    } catch (failure) {
      await patch(message.id, { reaction: message.reaction })
      toast(failure instanceof ApiFailure ? failure.message : 'That didn’t go through. Try again.')
    }
  }

  const [drawing, setDrawing] = useState(false)
  const drawCards = async (spread: 'daily' | 'three') => {
    setDrawing(true)
    try {
      const { message, drawn } = await post<{ message: MessageDto; drawn: boolean }>('/api/cards', { slug, spread })
      if (!drawn) toast('One a day. Today’s is already on the table.')
      pinned.current = true
      await refresh((current) => current && (current.messages.some((item) => item.id === message.id) ? current : { ...current, messages: [...current.messages, message] }), { revalidate: false })
    } catch (failure) {
      toast(failure instanceof ApiFailure ? failure.message : 'That didn’t go through. Try again.')
    } finally {
      setDrawing(false)
    }
  }

  const markOpened = (message: MessageDto) => {
    if (message.opened) return
    void patch(message.id, { opened: true })
    post(`/api/messages/${message.id}/open`).then(
      () => mutate(INBOX),
      () => {},
    )
  }
  const playVoice = (message: MessageDto, supported: boolean) => {
    if (!supported) toast('This browser can’t play voices, so here’s the text.')
    markOpened(message)
  }

  const groups = useMemo(() => {
    const result: { role: 'user' | 'spirit'; messages: MessageDto[] }[] = []
    for (const message of messages ?? []) {
      const last = result.at(-1)
      if (last?.role === message.role) last.messages.push(message)
      else result.push({ role: message.role, messages: [message] })
    }
    return result
  }, [messages])

  if (error instanceof ApiFailure && error.code === 'not_bound') return <Missing title={`You and ${name} haven’t met`} />

  const last = awaitingReply(messages)
  const typing = chat.busy && !landed
  const dots = <Typing name={name} color={spirit.accent} recording={chat.recording} />
  const unanswered = !chat.busy && !chat.notice && last !== undefined
  const tookTooLong = unanswered && now > 0 && now - Date.parse(last.createdAt) > PATIENCE_MS

  return (
    <div className="relative flex h-full flex-col overflow-clip bg-black" data-format={format}>
      <Setting spirit={spirit} night={spot} />
      <header className="pad-top relative z-10 flex items-center gap-2 px-2 pb-2 [text-shadow:0_1px_10px_rgb(0_0_0/0.9)] lg:pointer-events-none lg:absolute lg:bottom-24 lg:left-28 lg:w-[34vw] lg:flex-wrap lg:items-end lg:gap-x-4 lg:gap-y-3 lg:p-0">
        <Link href={night ? '/after-dark' : '/inbox'} aria-label={night ? 'Back to After Dark' : 'Back to chats'} className="grid size-11 shrink-0 place-items-center rounded-full lg:hidden">
          <ChevronLeft aria-hidden className="size-7" />
        </Link>
        <div className="min-w-0 flex-1 lg:flex-none lg:basis-full">
          <h1 className="truncate text-xl leading-tight font-bold lg:text-7xl lg:tracking-tight">{name}</h1>
          {night && <p className="truncate text-sm font-semibold text-[#ff9ecb] lg:mt-2 lg:text-lg">With you at {night.name}</p>}
          {!night && here && <p className="truncate text-sm text-white/85 lg:mt-2 lg:line-clamp-2 lg:text-lg lg:leading-snug lg:whitespace-normal">{PLACES[here.place].name}, {here.doing}</p>}
          <p className="truncate text-xs text-white/65 lg:mt-1 lg:text-sm">{thread ? `${LEVELS[thread.level].name} · ` : ''}
            {thread?.loreCount ? `Remembers ${thread.loreCount} ${thread.loreCount === 1 ? 'thing' : 'things'}` : 'AI character'}</p>
        </div>
        {night && (
          <Link href="/after-dark" aria-label="Say goodnight" className="pointer-events-auto flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-black/50 px-4 text-sm font-semibold backdrop-blur-md lg:border lg:border-white/30 lg:px-5 lg:text-base lg:hover:border-[#ff9ecb] lg:hover:text-[#ff9ecb]">
            <MoonStar aria-hidden className="size-5" /> <span><span className="max-lg:hidden">Say goodnight</span><span className="lg:hidden">Goodnight</span></span>
          </Link>
        )}
        {night && table && (
          <button type="button" onClick={table.sit} aria-label={table.label} className="pointer-events-auto flex size-11 shrink-0 items-center justify-center gap-2 rounded-full bg-black/50 font-semibold backdrop-blur-md lg:w-auto lg:border lg:border-white/30 lg:px-5 lg:hover:border-[#ff9ecb] lg:hover:text-[#ff9ecb]">
            <table.Icon aria-hidden className="size-5" /> <span className="hidden lg:inline">{table.label}</span>
          </button>
        )}
        {thread && !night && (
          <button type="button" onClick={() => open({ kind: 'table', seat: { with: slug } })} aria-label="Meet up" title="Meet up" className="pointer-events-auto flex size-11 shrink-0 items-center justify-center gap-2 rounded-full bg-black/50 font-semibold backdrop-blur-md lg:w-auto lg:border lg:border-white/30 lg:px-5 lg:hover:border-lit lg:hover:text-lit">
            <Footprints aria-hidden className="size-5" /> <span className="hidden lg:inline">Meet up</span>
          </button>
        )}
        {thread && !night && (
          <span className="pr-3 lg:pb-2.5">
            <StreakBadge streak={thread.streak} />
          </span>
        )}
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col lg:ml-auto lg:w-[min(42rem,48vw)] lg:pr-10 lg:pb-24">
      <div
        ref={list}
        role="log"
        aria-label={`Chat with ${name}`}
        className={`scroll-area flex-1 pb-4 ${night ? '[mask-image:linear-gradient(transparent_25%,black_62%)]' : '[mask-image:linear-gradient(transparent,black_12%)]'} lg:[mask-image:linear-gradient(transparent,black_6rem)]`}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
          pinned.current = scrollHeight - scrollTop - clientHeight < 80
        }}
      >
        {/* What is said stands at the bottom, next to where it is answered. */}
        <div className={`${night ? 'date ' : ''}flex min-h-full flex-col justify-end`}>
        <p className="px-8 pt-24 text-center text-xs leading-relaxed text-balance text-white/60">
          {night && `${name} is an AI character. What’s said here stays in After Dark.`}
          {!night && format === 'MESSENGER' && `This chat stays. Save a message to Lore if you want ${name} to always remember it.`}
          {format === 'CARDS' && 'For fun and for thinking out loud, not for big decisions. This chat stays.'}
        </p>
        {me?.ai === 'demo' && <p className="mx-4 mt-3 rounded-xl bg-streak/10 px-3 py-2 text-center text-xs text-streak">Demo replies. No AI is connected.</p>}
        {error && !messages && (
          <div className="px-8 pt-10 text-center">
            <p className="text-muted">This chat didn’t load.</p>
            <button type="button" onClick={() => refresh()} className="btn btn-quiet mt-4">
              Try again
            </button>
          </div>
        )}

        {groups.map((group) => (
          <Turn key={group.messages[0].id} role={group.role} spirit={spirit}>
            {group.messages.map((message) =>
              message.kind === 'cards' ? (
                deck && (
                  <CardSpread
                    key={message.id}
                    message={message}
                    spirit={spirit}
                    deck={deck}
                    onTurn={() => markOpened(message)}
                    onAsk={message === messages?.at(-1) && !chat.busy ? (text) => send({ text, kind: 'text' }) : undefined}
                  />
                )
              ) : message.snap ? (
                <Photo key={message.id} snap={message.snap} name={name} onSeen={() => markOpened(message)} />
              ) : message.kind === 'voice' ? (
                <VoiceLine key={message.id} message={message} spirit={spirit} onPlay={(supported) => playVoice(message, supported)} onSave={(saved) => save(message, saved)} />
              ) : (
                <Fragment key={message.id}>
                  {message.scene && <p className="py-2 text-center text-xs text-muted">{spotOf(message.scene, name).name}</p>}
                  <TextBubble message={message} format={format} onSave={(saved) => save(message, saved)} onReact={(reaction) => react(message, reaction)} />
                  <PictureOffer message={message} slug={slug} name={name} />
                </Fragment>
              ),
            )}
          </Turn>
        ))}

        {typing &&
          (chat.reply || !chat.outgoing.length) &&
          (
            <Turn role="spirit" spirit={spirit}>
              {!chat.reply ? (
                dots
              ) : format === 'CARDS' ? (
                <Bubble role="spirit" format={format} testId="streaming">
                  <Reveal text={chat.reply} complete={chat.final !== null} onShown={chat.settle} />
                </Bubble>
              ) : (
                <div data-testid="streaming" className="flex max-w-full flex-col items-start gap-1">
                  <Texts text={chat.reply} complete={chat.final !== null} dots={dots} onStep={stick} onShown={chat.settle}>
                    {(part) => (
                      <Bubble role="spirit" format={format}>
                        {part}
                      </Bubble>
                    )}
                  </Texts>
                </div>
              )}
            </Turn>
          )}
        {chat.outgoing.length > 0 &&
          (
            <Turn role="user" spirit={spirit}>
              {chat.outgoing.map((line, index) => (
                <div key={index} className="opacity-60">
                  <Bubble role="user" format={format}>
                    {night ? acted(line.text) : line.text}
                  </Bubble>
                </div>
              ))}
            </Turn>
          )}

        {latest?.go && !chat.busy && <GoAlong spirit={spirit} {...latest.go} />}
        {thread?.introduction && latest?.role === 'spirit' && !latest.go && !chat.busy && <Introduced slug={thread.introduction} by={name} said={latest.text ?? ''} />}
        {chat.notice?.support ? (
          <div className="px-4 pt-5">
            <SupportCard message={chat.notice.message} />
          </div>
        ) : (
          chat.notice && (
            <div className="px-6 pt-5 text-center text-sm text-balance text-muted" role="alert">
              <p>{chat.notice.message}</p>
              {chat.notice.kind === 'limit' && <MoreMessages onBought={() => chat.notice?.held && void send(chat.notice.held)} />}
              {(chat.notice.kind === 'failed' || chat.notice.kind === 'stopped') && last && (
                <button type="button" onClick={() => chat.retry()} className="btn btn-quiet mt-3 min-h-10 text-sm">
                  Try again
                </button>
              )}
            </div>
          )
        )}
        {unanswered &&
          (tookTooLong ? (
            <div className="px-6 pt-5 text-center text-sm text-muted">
              <p>No answer yet.</p>
              <button type="button" onClick={() => chat.retry()} className="btn btn-quiet mt-3 min-h-10 text-sm">
                Try again
              </button>
            </div>
          ) : (
            <div className="px-4 pt-3">
              <Quiet pulse>Delivered</Quiet>
            </div>
          ))}
        </div>
      </div>

      {listening && (
        <Moves
          key={listening}
          slug={slug}
          after={listening}
          moment={moment}
          table={table}
          onPick={(text) => {
            pinned.current = true
            void send({ text, kind: 'text' })
          }}
        />
      )}
      {!night && messages && !messages.some((message) => message.role === 'user') && !chat.busy && (
        <div className="flex flex-wrap justify-center gap-2 px-4 pb-3">
          {spirit.quickReplies.map((line) => (
            <button key={line} type="button" onClick={() => send({ text: line, kind: 'text' })} className="min-h-10 rounded-full border border-white/30 bg-black/45 px-4 py-1.5 text-sm font-semibold backdrop-blur-md transition-colors hover:border-lit hover:text-lit">
              {line}
            </button>
          ))}
        </div>
      )}
      {deck && (
        <div role="group" aria-label="Draw" className="flex justify-center gap-2 px-4 pb-3">
          {(['daily', 'three'] as const).map((spread) => (
            <button
              key={spread}
              type="button"
              disabled={drawing || !messages}
              onClick={() => drawCards(spread)}
              className="flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold backdrop-blur-md disabled:opacity-50"
              style={{ borderColor: `color-mix(in srgb, ${spirit.accent} 60%, transparent)`, background: `color-mix(in srgb, ${spirit.accent} 14%, rgb(0 0 0 / 0.5))` }}
            >
              <GalleryVerticalEnd aria-hidden className="size-4" style={{ color: spirit.accent }} />
              {spread === 'daily' ? deck.daily : deck.spread}
            </button>
          ))}
        </div>
      )}
      <RunningLow allowance={me?.allowance} />
      <div className={`px-3 pt-1 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:pb-0 ${night ? '[&_[type=submit]]:bg-[#ff6fb5]' : ''}`}>
      <Composer
        bare
        hint={night ? `Talk to ${name}` : `Say something to ${name}`}
        name={name}
        busy={false}
        focusSignal={focusSignal}
        eager={night !== null}
        onSend={(text) => {
          pinned.current = true
          void send({ text, kind: 'text' })
        }}
        onDraft={(started) => (drafting.current = started)}
      />
      </div>
      </div>
    </div>
  )
}

function Typing({ name, recording, color = 'var(--color-spirit)' }: { name: string; recording: boolean; color?: string }) {
  if (recording) {
    return (
      <p className="flex min-h-10 animate-breathe items-center gap-2 pl-3 text-[0.9375rem] text-muted">
        <Mic aria-hidden className="size-4 text-voice" /> {name} is recording a voice note…
      </p>
    )
  }
  return (
    <p className="flex min-h-10 items-center gap-1 pl-3" aria-label={`${name} is typing`}>
      {[0, 1, 2].map((dot) => (
        <span key={dot} aria-hidden className="size-1.5 animate-dot rounded-full" style={{ background: color, animationDelay: `${dot * 140}ms` }} />
      ))}
    </p>
  )
}

function Missing({ title }: { title: string }) {
  return (
    <div className="relative flex h-full flex-col items-center justify-center px-8 text-center">
      <RoomBehind place="cafe" />
      <h1 className="relative text-xl font-bold">{title}</h1>
      <Link href="/" className="btn btn-plain relative mt-6">
        Go into town
      </Link>
    </div>
  )
}

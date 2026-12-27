'use client'

import { ArrowDown, ArrowUp, Flame, Heart, Ticket } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useCast } from '@/components/murmur/faces'
import { Moment } from '@/components/murmur/moment'
import { useOverlayOpen, useOverlays } from '@/components/overlays'
import { editionOf } from '@/components/town/now-card'
import { Avatar } from '@/components/ui/avatar'
import { useFeed, useTown } from '@/lib/client/data'
import { readStore, twistStore } from '@/lib/client/stores'

const TABS = ['Everyone', 'Following'] as const

/** The town's own social network, one moment after the other, each as large as the window. */
export function Murmur() {
  const { town, plots } = useTown()
  const { open } = useOverlays()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Everyone')
  const { loved } = useFeed()
  const cast = useCast()
  const news = town?.news
  const twist = town?.twist
  useEffect(() => {
    if (news && (news.posts > readStore.get().posts || news.answers > readStore.get().answers)) readStore.set(news)
  }, [news])
  useEffect(() => {
    if (twist) twistStore.set(editionOf(twist))
  }, [twist])
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <h1 className="sr-only">Murmur</h1>
      <Timeline key={tab} following={tab === 'Following'} />
      <header className="pad-top pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 px-5 *:pointer-events-auto lg:px-[7vw] lg:pt-6">
        <div role="tablist" aria-label="Whose posts" className="flex gap-5 lg:gap-7">
          {TABS.map((name) => (
            <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`min-h-11 text-lg font-bold transition-colors [text-shadow:0_1px_8px_black] lg:text-xl ${tab === name ? '' : 'text-white/55 hover:text-white'}`}>
              {name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-5">
          <ol aria-label="Most loved this week" className="hidden items-center gap-3 lg:flex">
            {loved.slice(0, 5).flatMap(({ slug, hearts }, index) =>
              cast([slug]).map((spirit) => (
                <li key={slug}>
                  <button type="button" aria-label={`${spirit.name}, ${hearts} hearts this week`} onClick={() => open({ kind: 'dossier', slug })} className="relative block rounded-full transition-transform hover:-translate-y-0.5">
                    <Avatar spirit={spirit} size={46} ring={index ? undefined : 'var(--color-lit)'} />
                    {index === 0 && <Ticket aria-hidden className="absolute -top-1.5 -right-1.5 size-5 -rotate-12 fill-ink text-lit" />}
                    <span className="absolute -bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/80 px-1.5 text-xs font-bold tabular-nums"><Heart aria-hidden className="size-2.5 fill-[#ff6b81] text-[#ff6b81]" />{hearts}</span>
                  </button>
                </li>
              )),
            )}
          </ol>
          <button type="button" onClick={() => open({ kind: 'watching' })} className="flex min-h-11 items-center gap-2 rounded-full bg-black/45 px-4 font-semibold backdrop-blur-md transition-colors hover:bg-black/65">
            <Flame aria-hidden className={`size-5 ${plots.some(({ voting }) => voting) ? 'text-lit' : ''}`} /> What’s on
          </button>
        </div>
      </header>
    </div>
  )
}

function Timeline({ following }: { following: boolean }) {
  const feed = useFeed({ following })
  const { town } = useTown()
  const covered = useOverlayOpen()
  const area = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  /** The newest one they have had on the screen. */
  const [top, setTop] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const { posts, more } = feed
  const newest = posts[0]?.id
  if (newest && !index && top !== newest) setTop(newest)
  const unseen = top ? posts.findIndex(({ id }) => id === top) : 0

  const next = useRef(more)
  useEffect(() => {
    next.current = more
  })
  useEffect(() => {
    if (!end.current) return
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && next.current?.(), { root: area.current, rootMargin: '300%' })
    watcher.observe(end.current)
    return () => watcher.disconnect()
  }, [posts.length])

  const step = (by: 1 | -1) => area.current?.scrollBy({ top: by * area.current.clientHeight, behavior: 'smooth' })
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (covered || event.metaKey || event.ctrlKey || event.altKey) return
    const by = event.key === 'ArrowDown' || event.key === 'PageDown' ? 1 : event.key === 'ArrowUp' || event.key === 'PageUp' ? -1 : 0
    if (!by) return
    event.preventDefault()
    step(by)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  // A challenge waiting for their vote stays on top, wherever it was in the day.
  const vote = following ? undefined : posts.find(({ kind, day }) => kind === 'twist' && day === town?.twist?.day && town?.twist?.open)
  const inOrder = vote ? [vote, ...posts.filter((post) => post !== vote)] : posts
  const quiet = feed.pages ? !posts.length : true
  return (
    <div className="absolute inset-0">
      <div ref={area} data-testid="timeline" className="scroll-area h-full snap-y snap-mandatory [container-type:size] lg:[scrollbar-width:none]" onScroll={({ currentTarget }) => setIndex(Math.round(currentTarget.scrollTop / currentTarget.clientHeight))}>
        {inOrder.map((post, place) => (
          <Moment key={post.id} post={post} at={feed.at} first={place === 0} again={post.slug !== null && inOrder.slice(0, place).filter(({ slug }) => slug === post.slug).length % 2 === 1} onHeart={({ id }, on) => feed.heart(id, on)} />
        ))}
        <div ref={end} />
      </div>
      {quiet && (
        <div className="absolute inset-0 flex flex-col justify-end">
          <div aria-hidden className="absolute inset-0 scale-105 bg-[url(/media/story/lights-wide.webp)] bg-cover bg-center blur-[5px] brightness-50" />
          <div className="relative px-5 pb-28 lg:ml-[7vw] lg:max-w-2xl lg:px-0 lg:pb-32">
            {feed.pages ? (
              <p className="text-3xl leading-tight font-bold text-balance lg:text-5xl">
                {following ? 'Follow somebody, and what they say and get up to is here. Tap a name to start.' : town?.lives === false ? 'Nobody is posting. The town needs a connected AI model to live by itself.' : 'It’s quiet for now. Somebody is about to say something they shouldn’t.'}
              </p>
            ) : feed.error ? (
              <>
                <p className="text-3xl font-bold">Murmur didn’t load.</p>
                <button type="button" onClick={feed.retry} className="btn btn-lit mt-5 rounded-full">Try again</button>
              </>
            ) : (
              <p className="animate-breathe text-3xl font-bold lg:text-5xl">Listening in…</p>
            )}
          </div>
        </div>
      )}
      {index > 0 && unseen > 0 && (
        <button type="button" onClick={() => area.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="btn btn-lit absolute top-[calc(env(safe-area-inset-top)+4.25rem)] left-1/2 z-10 -translate-x-1/2 rounded-full shadow-xl lg:top-6">
          <ArrowUp aria-hidden className="size-4" /> {unseen} new {unseen === 1 ? 'post' : 'posts'}
        </button>
      )}
      <div className="absolute right-6 bottom-6 z-10 hidden gap-2 lg:flex">
        <button type="button" aria-label="Back to the one before" disabled={!index} onClick={() => step(-1)} className="grid size-13 place-items-center rounded-full bg-black/45 backdrop-blur-md transition enabled:hover:bg-black/70 disabled:opacity-35"><ArrowUp aria-hidden className="size-6" /></button>
        <button type="button" aria-label="Next one" disabled={index >= inOrder.length - 1} onClick={() => step(1)} className="grid size-13 place-items-center rounded-full bg-lit text-ink transition enabled:hover:brightness-110 disabled:opacity-35"><ArrowDown aria-hidden className="size-6" /></button>
      </div>
    </div>
  )
}

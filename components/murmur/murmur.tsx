'use client'

import { ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Post } from '@/components/murmur/post'
import { Watching } from '@/components/murmur/watching'
import { editionOf } from '@/components/town/now-card'
import { useFeed, useTown } from '@/lib/client/data'
import { readStore, twistStore } from '@/lib/client/stores'

const TABS = ['Everyone', 'Following', 'The cast'] as const
type Tab = (typeof TABS)[number]

/** The town's own social network. What the residents are up to, in their own words, and a say in it for whoever reads along. */
export function Murmur() {
  const { town, scenes } = useTown()
  const [tab, setTab] = useState<Tab>('Everyone')
  const everyone = useFeed()
  const news = town?.news
  const twist = town?.twist
  useEffect(() => {
    if (news && (news.posts > readStore.get().posts || news.answers > readStore.get().answers)) readStore.set(news)
  }, [news])
  useEffect(() => {
    if (twist) twistStore.set(editionOf(twist))
  }, [twist])
  // Where something happened last.
  const place = scenes[0]?.place ?? 'cafe'
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div aria-hidden className="absolute -inset-10 transition-[background-image] duration-1000" style={{ background: `url(/media/places/${place}.webp) center / cover`, filter: 'blur(9px) brightness(0.38)' }} />
    <div className="relative mx-auto grid h-full max-w-[72rem] lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:gap-10 lg:px-8">
      <div className="flex min-h-0 flex-col max-lg:bg-ink/65 lg:border-x lg:border-line lg:bg-ink/70">
        <header className="pad-top shrink-0 border-b border-line bg-ink/70 backdrop-blur-xl lg:bg-transparent">
          <h1 className="px-4 text-3xl font-extrabold tracking-tight lg:px-6 lg:pt-3 lg:text-4xl">Murmur</h1>
          <div role="tablist" aria-label="Whose posts" className="mt-1 flex">
            {TABS.map((name) => (
              <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`relative min-h-12 flex-1 font-semibold transition-colors ${name === 'The cast' ? 'lg:hidden' : ''} ${tab === name ? '' : 'text-muted hover:text-fg'}`}>
                {name}
                {tab === name && <span aria-hidden className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-lit" />}
              </button>
            ))}
          </div>
        </header>
        {tab === 'The cast' ? (
          <div className="scroll-area min-h-0 flex-1 px-4 pt-5 pb-28 lg:hidden">
            <Watching feed={everyone} />
          </div>
        ) : (
          <Timeline key={tab} following={tab === 'Following'} />
        )}
      </div>
      <aside aria-label="The cast" className="scroll-area hidden min-h-0 pt-8 pb-28 lg:block">
        <Watching feed={everyone} />
      </aside>
    </div>
    </div>
  )
}

function Timeline({ following }: { following: boolean }) {
  const feed = useFeed({ following })
  const { town } = useTown()
  const area = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  /** The newest one they have had on the screen. */
  const [top, setTop] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const { posts, more } = feed
  const newest = posts[0]?.id
  if (newest && !scrolled && top !== newest) setTop(newest)
  const unseen = top ? posts.findIndex(({ id }) => id === top) : 0

  const next = useRef(more)
  useEffect(() => {
    next.current = more
  })
  useEffect(() => {
    if (!end.current) return
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && next.current?.(), { root: area.current, rootMargin: '600px' })
    watcher.observe(end.current)
    return () => watcher.disconnect()
  }, [posts.length])

  // A challenge waiting for their vote stays on top, wherever it was in the day.
  const open = following ? undefined : posts.find(({ kind, day }) => kind === 'twist' && day === town?.twist?.day && town?.twist?.open)
  const inOrder = open ? [open, ...posts.filter((post) => post !== open)] : posts
  return (
    <div className="relative min-h-0 flex-1">
      <div ref={area} data-testid="timeline" className="scroll-area h-full pb-28" onScroll={({ currentTarget }) => setScrolled(currentTarget.scrollTop > 300)}>
        {inOrder.map((post) => (
          <Post key={post.id} post={post} at={feed.at} onHeart={({ id }, on) => feed.heart(id, on)} />
        ))}
        {!feed.pages && !feed.error && (
          <ul aria-hidden className="animate-breathe">
            {[0, 1, 2, 3].map((key) => (
              <li key={key} className="flex gap-3.5 border-b border-line px-4 py-5 lg:px-6">
                <span className="size-12 rounded-full bg-raised" />
                <span className="flex-1 space-y-2.5 pt-1"><span className="block h-4 w-28 rounded bg-raised" /><span className="block h-4 rounded bg-raised" /><span className="block h-4 w-2/3 rounded bg-raised" /></span>
              </li>
            ))}
          </ul>
        )}
        {feed.error && !feed.pages && (
          <div className="px-8 pt-16 text-center">
            <p className="text-muted">Murmur didn’t load.</p>
            <button type="button" onClick={feed.retry} className="btn btn-quiet mt-4">Try again</button>
          </div>
        )}
        {feed.pages && !posts.length && (
          <p className="mx-auto max-w-xs px-6 pt-16 text-center text-lg leading-relaxed text-balance text-muted">
            {following ? 'Follow somebody, and what they say and get up to is here. Tap a face to start.' : town?.lives === false ? 'Nobody is posting. The town needs a connected AI model to live by itself.' : 'It’s quiet for now. Somebody is about to say something they shouldn’t.'}
          </p>
        )}
        <div ref={end} />
      </div>
      {scrolled && unseen > 0 && (
        <button type="button" onClick={() => area.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="btn btn-lit absolute top-3 left-1/2 -translate-x-1/2 rounded-full shadow-xl">
          <ArrowUp aria-hidden className="size-4" /> {unseen} new {unseen === 1 ? 'post' : 'posts'}
        </button>
      )}
    </div>
  )
}

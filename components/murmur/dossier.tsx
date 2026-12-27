'use client'

import { Check, Heart, MessageSquare, Plus, X } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCast } from '@/components/murmur/faces'
import { Post } from '@/components/murmur/post'
import { Dialog, useOverlays } from '@/components/overlays'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useBonds, useFeed, useSpirit, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { useNow } from '@/lib/client/time'
import { PLACES, townTime, whereIs } from '@/lib/town'

const standing = (warmth: number) => (warmth <= -4 ? 'Not speaking' : warmth < 1 ? 'Prickly' : warmth < 6 ? 'On good terms' : 'Thick as thieves')

/** For whoever cannot get enough of somebody: where they are, how things stand with everybody, and all they have said. */
export function Dossier({ slug, onClose }: { slug: string; onClose: () => void }) {
  const spirit = useSpirit(slug)
  const { plans, town, couples, plots } = useTown()
  const { open, toast, clear } = useOverlays()
  const feed = useFeed({ who: slug })
  const bonds = useBonds()
  const spark = useSpark()
  const router = useRouter()
  const cast = useCast()
  const now = useNow()
  if (!spirit) return null
  const doing = whereIs(spirit, townTime(new Date(now)), plans)
  const follows = feed.follows.includes(slug)
  const rank = feed.loved.findIndex((one) => one.slug === slug)
  const couple = couples.find(({ who }) => who.includes(slug))
  const [partner] = cast(couple?.who.filter((other) => other !== slug) ?? [])
  const ties = (town?.ties ?? []).filter(({ who }) => who.includes(slug)).toSorted((a, b) => Math.abs(b.warmth) - Math.abs(a.warmth)).slice(0, 4)
  const theirs = plots.filter(({ who, outcome }) => who.includes(slug) && outcome === null)
  return (
    <Dialog label={spirit.name} onClose={onClose} className="bg-ink">
      <div className="scroll-area h-full pb-10">
        <div className="relative aspect-[4/5] max-h-[62vh] w-full lg:max-h-[30rem]">
          <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-top" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
          <div className="absolute inset-x-5 bottom-2">
            {rank >= 0 && (
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Heart aria-hidden className="size-4 text-[#ff6b81]" fill="currentColor" />
                {feed.loved[rank].hearts} this week, {rank === 0 ? 'the most of anybody' : `number ${rank + 1} in town`}
              </p>
            )}
            <h2 className="mt-1 text-4xl leading-none font-extrabold tracking-tight">{spirit.name}</h2>
            <p className="mt-2 leading-snug text-fg/85">{spirit.tagline}</p>
          </div>
        </div>
        <div className="flex gap-2.5 px-5 pt-3">
          <button
            type="button"
            aria-pressed={follows}
            disabled={!feed.pages}
            onClick={() => void feed.follow(slug, !follows).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
            className={`btn flex-1 ${follows ? 'btn-quiet' : 'btn-lit'}`}
          >
            {follows ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <Plus aria-hidden className="size-4" strokeWidth={3} />}
            {follows ? 'Following' : 'Follow'}
          </button>
          <button
            type="button"
            onClick={() => {
              clear()
              if (bonds.has(slug)) router.push(`/inbox/${slug}`)
              else void spark(slug)
            }}
            className="btn btn-plain flex-1"
          >
            <MessageSquare aria-hidden className="size-4" /> {bonds.has(slug) ? 'Chat' : `Meet ${spirit.name}`}
          </button>
        </div>
        <div className="px-5">
          {doing && <p className="mt-4 leading-snug"><span className="text-muted">Right now, at {PLACES[doing.place].name}:</span> {doing.doing}</p>}
          {partner && <p className="mt-2 leading-snug"><span className="text-muted">{couple!.state === 'married' ? 'Married to' : 'Together with'}</span> {partner.name}</p>}
          {theirs.map((plot) => (
            <button key={plot.id} type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="mt-3 block w-full rounded-xl bg-lit/12 px-4 py-3 text-left leading-snug hover:bg-lit/18">
              <span className="block text-sm font-semibold text-lit">In the middle of it</span>
              <span className="font-bold">{plot.title}.</span> {plot.premise}
            </button>
          ))}
          {ties.length > 0 && (
            <section aria-label="With the others" className="mt-6">
              <h3 className="text-lg font-extrabold">With the others</h3>
              <ul className="mt-1">
                {ties.map(({ who, warmth, note }) => {
                  const [other] = cast(who.filter((one) => one !== slug))
                  return (
                    other && (
                      <li key={who.join()}>
                        <button type="button" onClick={() => open({ kind: 'dossier', slug: other.slug })} className="flex w-full items-start gap-3 py-2.5 text-left leading-snug">
                          <Avatar spirit={other} size={40} />
                          <span className="min-w-0 flex-1">
                            <span className="font-bold">{other.name}</span> <span className={`text-sm font-semibold ${warmth < 1 ? 'text-snap' : 'text-[#7fc68a]'}`}>{standing(warmth)}</span>
                            <span className="block text-[0.9375rem] text-fg/80">{note}</span>
                          </span>
                        </button>
                      </li>
                    )
                  )
                })}
              </ul>
            </section>
          )}
        </div>
        {feed.posts.length > 0 && (
          <section aria-label="Lately" className="mt-6">
            <h3 className="px-5 text-lg font-extrabold">Lately</h3>
            {feed.posts.map((post) => <Post key={post.id} post={post} at={feed.at} onHeart={({ id }, on) => feed.heart(id, on)} />)}
            {feed.more && <button type="button" onClick={feed.more} className="btn btn-quiet mx-5 mt-4">Show more</button>}
          </section>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="glass absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 grid size-11 place-items-center rounded-full">
        <X aria-hidden className="size-5" />
      </button>
    </Dialog>
  )
}

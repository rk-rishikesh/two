'use client'

import { MessageCircle, Volume2 } from 'lucide-react'
import Image from 'next/image'
import { ago, Conductor, Face, useCast, useNameOf } from '@/components/murmur/faces'
import { Poll } from '@/components/murmur/poll'
import { HeartButton, type OnHeart } from '@/components/murmur/post'
import { useOverlays } from '@/components/overlays'
import { useWhereabouts } from '@/components/thread/setting'
import { isPrivate } from '@/components/ui/avatar'
import { useTown } from '@/lib/client/data'
import { isSpot, spotOf } from '@/lib/scene'
import type { PostDto, PublicSpirit } from '@/lib/types'

/** The less they say, the larger it is. */
const sizeOf = ({ length }: string) =>
  length < 90 ? 'text-[1.75rem] lg:text-[clamp(2.25rem,3.6vw,3.5rem)]' : length < 170 ? 'text-[1.4375rem] lg:text-[clamp(1.75rem,2.6vw,2.625rem)]' : 'text-[1.25rem] lg:text-[clamp(1.5rem,2.1vw,2.125rem)]'

/** Residents whose second picture shows their face too. */
const TWO_FACES = new Set(['amara', 'ash', 'bee', 'dev', 'jonah', 'juno', 'kai', 'leo', 'mika', 'tess', 'zuri'])

const PILL = 'flex min-h-12 items-center gap-2 rounded-full bg-white/12 px-4 font-semibold backdrop-blur-md transition-colors hover:bg-white/20'

/** One post, as large as the window: whoever said it, where it happened, and what the others make of it. */
export function Moment({ post, at, onHeart, first, again }: { post: PostDto; at: number; onHeart: OnHeart; first: boolean; /** The one before by the same person showed their first picture. */ again: boolean }) {
  const { open } = useOverlays()
  const nameOf = useNameOf()
  const cast = useCast()
  const { town, plots } = useTown()
  const plot = plots.find(({ id }) => id === post.plot)
  const twist = post.kind === 'twist' && town?.twist?.day === post.day ? town.twist : null
  const isAloud = post.slug === null
  const people = cast(post.slug ? [post.slug] : post.who.slice(0, 2))
  const place = isSpot(post.place) ? spotOf(post.place, people[0]?.name) : null
  const name = nameOf(post)
  const enter = () => open({ kind: 'post', id: post.id })
  return (
    <article aria-label={`${name}, ${ago(post.at, at)}`} data-kind={post.kind} className="moment relative flex min-h-[100cqh] snap-start snap-always flex-col justify-end overflow-hidden bg-black">
      <Stage people={people} picture={place?.picture} isAloud={isAloud} photo={post.photo} first={first} again={again} />
      <div className="relative px-5 pt-24 pb-[calc(env(safe-area-inset-bottom)+5.25rem)] lg:ml-[7vw] lg:w-[min(44rem,50vw)] lg:px-0 lg:pt-28 lg:pb-28">
        <p className="flex items-center gap-2.5 [text-shadow:0_1px_8px_black]">
          {isAloud && <Conductor size={40} />}
          {post.slug ? (
            <button type="button" aria-label={`About ${name}`} onClick={() => open({ kind: 'dossier', slug: post.slug! })} className="text-xl font-extrabold hover:text-lit lg:text-2xl">{name}</button>
          ) : (
            <span className="text-xl font-extrabold text-lit">{name}</span>
          )}
          <span className="min-w-0 truncate text-white/70">{ago(post.at, at)}{place && `, ${place.name}`}</span>
        </p>
        {twist && <h2 className="mt-3 text-[2.5rem] leading-[0.95] font-extrabold tracking-tighter text-balance lg:text-[clamp(3rem,min(5.6vw,10vh),5.5rem)]">{twist.title}</h2>}
        <button type="button" onClick={enter} className={`mt-3 w-full text-left text-pretty [text-shadow:0_1px_14px_rgb(0_0_0/0.7)] ${twist ? 'line-clamp-3 text-[1.0625rem] leading-normal text-white/90 lg:mt-5 lg:text-xl' : `block leading-[1.25] font-semibold tracking-tight ${sizeOf(post.text)}`}`}>
          {post.text}
        </button>
        {plot && (
          <button type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="mt-1 min-h-11 font-semibold text-lit hover:underline">
            Part of “{plot.title}”
          </button>
        )}
        {twist && <Poll twist={twist} wide />}
        {!twist && post.latest.length > 0 && (
          <button type="button" onClick={enter} aria-label="Read the answers" className="mt-4 flex w-full flex-col items-start gap-2 text-left lg:mt-6">
            {post.latest.map((reply) => (
              <span key={reply.id} className="flex max-w-full items-end gap-2.5">
                <Face post={reply} size={38} />
                <span className={`min-w-0 rounded-[1.25rem] rounded-bl-md px-4 py-2.5 leading-snug backdrop-blur-md transition-colors ${reply.mine ? 'bg-you/35' : 'bg-white/14 hover:bg-white/20'}`}>
                  <span className="block text-sm font-bold text-white/75">{nameOf(reply)}</span>
                  <span className="line-clamp-2">{reply.text}</span>
                </span>
              </span>
            ))}
          </button>
        )}
        <div className="mt-4 flex items-center gap-2 lg:mt-6">
          <HeartButton post={post} onHeart={onHeart} className={PILL} />
          <button type="button" onClick={enter} aria-label={`${post.replies} ${post.replies === 1 ? 'answer' : 'answers'}, say something`} className={`${PILL} min-w-0 flex-1 lg:max-w-80`}>
            <MessageCircle aria-hidden className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-left font-medium text-white/75">Join in</span>
            {post.replies > 0 && <span className="tabular-nums">{post.replies}</span>}
          </button>
          {post.scene && (
            <button type="button" onClick={() => open({ kind: 'scene', id: post.scene! })} className={PILL}>
              <Volume2 aria-hidden className="size-5" /> Hear it
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

/** Where it happened, with whoever it is about in front. The Conductor is never seen, only the empty bus. */
function Stage({ people, picture, isAloud, photo, first, again }: { people: PublicSpirit[]; picture?: string; isAloud: boolean; photo: string | null; first: boolean; again: boolean }) {
  const pair = people.length > 1
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {isAloud ? <Image src="/media/story/seats-wide.webp" alt="" fill sizes="100vw" className="scale-105 object-cover blur-[3px]" /> : picture ? <Backdrop src={picture} /> : people[0] && <Whereabouts spirit={people[0]} />}
      {photo ? (
        <div className="absolute inset-0 lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[46vw] lg:[mask-image:linear-gradient(to_left,black_70%,transparent)]">
          <Image src={photo} unoptimized alt="" fill sizes="(max-width: 1023px) 100vw, 46vw" className="object-cover" />
        </div>
      ) : (
        people.map((spirit, index) => (
          <div
            key={spirit.slug}
            className={`absolute top-0 overflow-hidden ${pair ? `h-[58%] w-[56%] [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)] lg:h-full lg:w-[29vw] ${index ? 'right-0' : 'left-0 lg:right-[22vw] lg:left-auto'}` : 'inset-x-0 h-[78%] lg:right-[3vw] lg:left-auto lg:h-full lg:w-[42vw] lg:[mask-image:linear-gradient(to_left,transparent,black_18%,black_62%,transparent)]'}`}
          >
            <Image src={again && TWO_FACES.has(spirit.slug) ? `/media/spirits/${spirit.slug}/story.webp` : spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading={first ? 'eager' : 'lazy'} sizes={pair ? '(max-width: 1023px) 60vw, 30vw' : '(max-width: 1023px) 100vw, 45vw'} className="camera-in object-cover object-top max-lg:[mask-image:linear-gradient(black_60%,transparent)]" />
          </div>
        ))
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black from-12% via-black/75 via-48% to-transparent to-80% lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 via-42% to-transparent to-74% max-lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent to-45% max-lg:hidden" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
      {isAloud && <div className="absolute inset-0 bg-[radial-gradient(90%_70%_at_0%_100%,rgb(150_44_24/0.5),transparent)]" />}
    </div>
  )
}

const Backdrop = ({ src }: { src: string }) => <Image src={src} alt="" fill sizes="100vw" className="scale-105 object-cover blur-[5px] brightness-75" />

function Whereabouts({ spirit }: { spirit: PublicSpirit }) {
  const here = useWhereabouts(spirit)
  return here && <Backdrop src={spotOf(here.place, spirit.name).picture} />
}

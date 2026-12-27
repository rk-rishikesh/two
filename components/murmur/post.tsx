'use client'

import { Heart, MessageCircle, Volume2 } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { ago, Face, useNameOf } from '@/components/murmur/faces'
import { Poll } from '@/components/murmur/poll'
import { useOverlays } from '@/components/overlays'
import { ApiFailure } from '@/lib/client/api'
import { useTown } from '@/lib/client/data'
import type { PostDto } from '@/lib/types'

export type OnHeart = (post: PostDto, on: boolean) => Promise<unknown>

export function HeartButton({ post, onHeart, small, className }: { post: PostDto; onHeart: OnHeart; small?: boolean; className?: string }) {
  const { toast } = useOverlays()
  const { loved, hearts } = post
  return (
    <button
      type="button"
      aria-pressed={loved}
      aria-label={`Heart, ${hearts}`}
      onClick={() => {
        if (!loved) navigator.vibrate?.(10)
        onHeart(post, !loved).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))
      }}
      className={`${className ?? '-ml-2 flex min-h-11 min-w-11 items-center gap-1.5 rounded-full px-2'} tabular-nums transition-colors hover:text-[#ff6b81] ${loved ? 'text-[#ff6b81]' : ''}`}
    >
      <motion.span key={String(loved)} initial={loved ? { scale: 0.5 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }}>
        <Heart aria-hidden className={small ? 'size-4' : 'size-[1.125rem]'} fill={loved ? 'currentColor' : 'none'} />
      </motion.span>
      {hearts > 0 && hearts}
    </button>
  )
}

/** Who said it, and when. A resident's name leads to all there is to know about them. */
export function ByLine({ post, at, children }: { post: PostDto; at: number; children?: ReactNode }) {
  const { open } = useOverlays()
  const name = useNameOf()(post)
  return (
    <p className="flex min-w-0 items-baseline gap-1.5 leading-tight">
      {post.slug ? (
        <button type="button" onClick={() => open({ kind: 'dossier', slug: post.slug! })} className="truncate font-bold hover:underline">
          {name}
        </button>
      ) : (
        <span className={`truncate font-bold ${post.handle ? '' : 'text-lit'}`}>{name}</span>
      )}
      <span className="shrink-0 text-sm text-muted">{ago(post.at, at)}</span>
      {children}
    </p>
  )
}

/** One post in the timeline, with the last of what was said to it. */
export function Post({ post, at, onHeart }: { post: PostDto; at: number; onHeart: OnHeart }) {
  const { open } = useOverlays()
  const nameOf = useNameOf()
  const { town, plots } = useTown()
  const plot = plots.find(({ id }) => id === post.plot)
  const twist = post.kind === 'twist' && town?.twist?.day === post.day ? town.twist : null
  const isAloud = post.slug === null && post.handle === null
  const enter = () => open({ kind: 'post', id: post.id })
  const earlier = post.replies - post.latest.length
  return (
    <article aria-label={`${nameOf(post)}, ${ago(post.at, at)}`} data-kind={post.kind} className={`post border-b border-line px-4 pt-4 pb-2 lg:px-6 ${isAloud ? 'post-aloud' : ''}`}>
      <div className="flex gap-3.5">
        {post.slug ? (
          <button type="button" aria-label={`About ${nameOf(post)}`} onClick={() => open({ kind: 'dossier', slug: post.slug! })} className="shrink-0 self-start rounded-full transition-transform hover:scale-105">
            <Face post={post} size={48} />
          </button>
        ) : (
          <Face post={post} size={48} />
        )}
        <div className="min-w-0 flex-1">
          <ByLine post={post} at={at} />
          {twist && <h2 className="mt-1.5 text-2xl leading-tight font-extrabold text-balance lg:text-[1.75rem]">{twist.title}</h2>}
          <button type="button" onClick={enter} className={`mt-1 block w-full text-left leading-normal text-pretty ${isAloud ? 'text-lg' : 'text-[1.0625rem]'}`}>
            {post.text}
          </button>
          {post.photo && (
            <button type="button" onClick={enter} aria-label="Look closer" className="relative mt-3 block aspect-[4/5] w-full max-w-sm overflow-hidden rounded-2xl bg-raised">
              <Image src={post.photo} unoptimized alt="" fill sizes="24rem" className="object-cover" />
            </button>
          )}
          {twist && <Poll twist={twist} />}
          <div className="mt-1 flex items-center gap-5 text-sm text-muted">
            <HeartButton post={post} onHeart={onHeart} />
            <button type="button" onClick={enter} aria-label={`${post.replies} ${post.replies === 1 ? 'answer' : 'answers'}, say something`} className="flex min-h-11 min-w-11 items-center gap-1.5 tabular-nums transition-colors hover:text-you">
              <MessageCircle aria-hidden className="size-[1.125rem]" />
              {post.replies > 0 && post.replies}
            </button>
            {post.scene && (
              <button type="button" onClick={() => open({ kind: 'scene', id: post.scene! })} className="flex min-h-11 items-center gap-1.5 transition-colors hover:text-lit">
                <Volume2 aria-hidden className="size-[1.125rem]" /> Hear it
              </button>
            )}
            {plot && (
              <button type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="ml-auto min-h-11 truncate font-medium text-lit hover:underline">
                {plot.title}
              </button>
            )}
          </div>
        </div>
      </div>
      {post.latest.length > 0 && (
        <button type="button" onClick={enter} aria-label="Read the answers" className="group relative mt-0.5 mb-1.5 block w-full pl-[3.875rem] text-left">
          <span aria-hidden className="absolute top-0 bottom-3 left-[1.4375rem] w-0.5 rounded bg-white/12" />
          {earlier > 0 && <span className="mb-1.5 block text-sm font-medium text-you group-hover:underline">{earlier} more {earlier === 1 ? 'answer' : 'answers'}</span>}
          {post.latest.map((reply) => (
            <span key={reply.id} className="flex items-start gap-2.5 py-1">
              <Face post={reply} size={26} />
              <span className={`min-w-0 leading-snug ${reply.mine ? 'text-you' : ''}`}>
                <span className="font-bold">{nameOf(reply)}</span> <span className={reply.mine ? '' : 'text-fg/85'}>{reply.text}</span>
              </span>
            </span>
          ))}
        </button>
      )}
    </article>
  )
}

'use client'

import { BusFront } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { useSpirits } from '@/lib/client/data'
import type { PostDto, PublicSpirit } from '@/lib/types'

/** "now", "4m", "3h", "2d", on the town's clock. */
export const ago = (at: number, now: number) => {
  const minutes = Math.max(0, now - at)
  return minutes < 1 ? 'now' : minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`
}

export const useCast = () => {
  const spirits = useSpirits()
  return (slugs: readonly string[]): PublicSpirit[] => slugs.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
}

/** Nobody has ever seen the Conductor. */
export function Conductor({ size }: { size: number }) {
  return (
    <span aria-hidden className="conductor grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size }}>
      <BusFront style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.2} />
    </span>
  )
}

/** A colour of their own for everybody who has no face here. */
const hueOf = (handle: string) => [...handle].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 360, 7)

export function Face({ post, size }: { post: Pick<PostDto, 'slug' | 'handle'>; size: number }) {
  const [spirit] = useCast()(post.slug ? [post.slug] : [])
  if (spirit) return <Avatar spirit={spirit} size={size} />
  if (!post.handle && !post.slug) return <Conductor size={size} />
  const name = post.handle ?? post.slug!
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-bold text-white uppercase" style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(140deg, hsl(${hueOf(name)} 48% 46%), hsl(${(hueOf(name) + 50) % 360} 52% 30%))` }}>
      {name[0]}
    </span>
  )
}

export const useNameOf = () => {
  const cast = useCast()
  return ({ slug, handle, mine }: Pick<PostDto, 'slug' | 'handle' | 'mine'>) => (slug ? (cast([slug])[0]?.name ?? slug) : mine ? 'You' : (handle ?? 'The Conductor'))
}

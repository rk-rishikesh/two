import Image from 'next/image'
import type { PublicSpirit } from '@/lib/types'

/** Next fetches pictures it resizes without the user's cookie, and these are only for them. */
export const isPrivate = (url: string) => url.startsWith('/api/')

export function Avatar({ spirit, size, ring, className = '' }: { spirit: PublicSpirit; size: number; ring?: string; className?: string }) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-full bg-raised ${className}`}
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px var(--color-ink), 0 0 0 4px ${ring}` : undefined }}
    >
      <Image src={spirit.avatarUrl} unoptimized={isPrivate(spirit.avatarUrl)} alt="" fill sizes={`${size}px`} className="object-cover" />
    </span>
  )
}

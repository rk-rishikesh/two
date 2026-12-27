import { motion } from 'motion/react'
import Image from 'next/image'
import type { ComponentProps, ReactNode } from 'react'
import { isPrivate } from '@/components/ui/avatar'

/** One picture as a whole screen. On a wide one it stands in the middle and melts into itself, out of focus. */
export function Backdrop({ src, person = false, dim = false }: { src?: string; /** Someone with words under them and the dock under that: smaller, so their face stays clear of both. */ person?: boolean; /** Behind a lot to read. */ dim?: boolean }) {
  if (!src) return null
  return (
    <motion.div aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
      <Image src={src} unoptimized={isPrivate(src)} alt="" fill sizes="50vw" className="hidden scale-110 object-cover opacity-75 blur-2xl lg:block" />
      <div className={`absolute inset-0 overflow-hidden lg:mx-auto ${person ? 'lg:w-[min(36vw,74vh)]' : 'lg:w-[max(46vw,34rem)]'} lg:[mask-image:linear-gradient(to_right,transparent,black_22%,black_78%,transparent)]`}>
        <Image src={src} unoptimized={isPrivate(src)} alt="" fill preload sizes="(max-width: 1023px) 100vw, 60vw" className="camera-in object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 via-35% to-black/15" />
      <div className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-black/60 to-transparent lg:hidden" />
      {dim && <div className="absolute inset-0 bg-black/55" />}
    </motion.div>
  )
}

/** One of a few to switch between: down the left of a wide screen, along the top of a phone. */
export function SideButton({ picture, name, line, on, className = '', ...rest }: { picture: ReactNode; name: string; line?: ReactNode; on: boolean } & Omit<ComponentProps<'button'>, 'children' | 'name'>) {
  return (
    <button type="button" {...rest} className={`flex flex-col items-center gap-1.5 text-center transition-opacity [text-shadow:0_1px_6px_black] lg:flex-none lg:flex-row lg:gap-3 lg:text-left ${on ? '' : 'opacity-65 hover:opacity-100'} ${className}`}>
      {picture && <span className={`rounded-full border-2 p-0.5 ${on ? 'border-lit' : 'border-transparent'}`}>{picture}</span>}
      <span className="leading-tight">
        <span className="block font-bold">{name}</span>
        <span className="text-xs text-white/75">{line}</span>
      </span>
    </button>
  )
}

/** What there is to read and press, at the foot of the picture and above the dock. */
export const Foot = ({ children }: { children: ReactNode }) => (
  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-6 pb-[calc(env(safe-area-inset-bottom)+6rem)] lg:pb-28">
    <div className="pointer-events-auto flex w-full max-w-3xl flex-col items-center text-center [text-shadow:0_2px_18px_black]">{children}</div>
  </div>
)

/** The second thing to do, next to a gold button. */
export const OUTLINED = 'inline-flex min-h-13 items-center justify-center gap-2 rounded-full border border-white/35 bg-black/45 px-6 font-semibold backdrop-blur-md transition-colors hover:border-lit hover:text-lit'
export const GOLD = 'btn btn-lit min-h-13 rounded-full px-10 text-lg [text-shadow:none]'

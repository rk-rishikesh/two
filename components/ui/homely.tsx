import Image from 'next/image'
import type { ReactNode } from 'react'

/** A painted room by day, as large as the window, with something to do on the right. On a phone the room is the top of the page. */
export function HomelyRoom({ place, look, children }: { place: 'home' | 'cafe'; /** Which part of the picture a narrow screen sees. */ look: string; children: ReactNode }) {
  return (
    <div className="daylight homely scroll-area relative h-full lg:overflow-hidden">
      <div className="relative flex min-h-full flex-col lg:block lg:h-full">
        <div aria-hidden className="absolute inset-x-0 top-0 h-[46rem] overflow-hidden lg:h-full">
          <Image src={`/media/places/${place}.webp`} alt="" fill loading="eager" sizes="(max-width: 1023px) 1310px, 100vw" className="scale-[1.02] object-cover blur-[2px]" style={{ objectPosition: look }} />
        </div>
        {children}
      </div>
    </div>
  )
}

/** What is in the room, left of the card. */
export const InTheRoom = ({ children }: { children: ReactNode }) => (
  <div className="pad-top relative isolate flex flex-col gap-5 max-lg:flex-1 pb-7 lg:absolute lg:inset-0 lg:justify-between lg:gap-3 lg:pt-7 lg:pb-24">{children}</div>
)

export const HomelyCard = ({ small = false, children }: { /** Only as tall as what is on it. */ small?: boolean; children: ReactNode }) => (
  <div className={`homely-card relative flex flex-col max-lg:rounded-t-3xl max-lg:pb-28 lg:absolute lg:right-6 lg:bottom-24 lg:w-[27.5rem] lg:rounded-3xl ${small ? '' : 'lg:top-6'}`}>{children}</div>
)

export const Signboard = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="signboard mx-5 w-fit px-5 pt-2.5 pb-3 lg:mx-8">
    <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-4xl">{title}</h1>
    {children && <p className="text-[0.9375rem] font-medium text-muted">{children}</p>}
  </header>
)

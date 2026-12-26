'use client'

import Image from 'next/image'
import { isPrivate } from '@/components/ui/avatar'
import { nightPicture, type NightSpotId } from '@/lib/after-dark'
import { useTown } from '@/lib/client/data'
import { useNow } from '@/lib/client/time'
import { spotOf } from '@/lib/scene'
import { townTime, whereIs } from '@/lib/town'
import type { PublicSpirit } from '@/lib/types'

/** Where they are and what they are doing, while the user talks to them. */
export function useWhereabouts(spirit: PublicSpirit) {
  const { plans } = useTown()
  const now = useNow()
  return now ? whereIs(spirit, townTime(new Date(now)), plans) : null
}

/** Who they are talking to, as large as the screen allows, in front of the place that person is in. */
export function Setting({ spirit, night }: { spirit: PublicSpirit; /** They are on a date, and this is where. */ night?: NightSpotId | null }) {
  const here = useWhereabouts(spirit)
  const place = night ?? here?.place
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {place && <Image key={place} src={night ? nightPicture(night) : spotOf(here!.place, spirit.name).picture} alt="" fill sizes="100vw" className={`scale-105 object-cover max-lg:hidden ${night ? 'blur-[3px]' : 'opacity-75 blur-[6px]'}`} />}
      <div className="absolute inset-0 overflow-hidden lg:right-auto lg:w-[42vw] lg:[mask-image:linear-gradient(to_right,black_60%,transparent)]">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw, 45vw" className="camera-in object-cover object-top" />
        {/* A portrait taken by day, in the light of the night quarter. */}
        {night && <div className="absolute inset-0 bg-[#6a4bb0]/70 mix-blend-multiply" />}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black from-5% via-black/70 via-45% to-black/25 lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-l from-black/85 via-black/60 via-45% to-transparent to-70% max-lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent to-45% max-lg:hidden" />
    </div>
  )
}

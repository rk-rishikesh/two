'use client'

import Image from 'next/image'
import { isPrivate } from '@/components/ui/avatar'
import { nightPicture, standing, type NightSpotId } from '@/lib/after-dark'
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
  if (night) return <Evening slug={spirit.slug} spot={night} />
  const place = here?.place
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {place && <Image key={place} src={spotOf(place, spirit.name).picture} alt="" fill sizes="100vw" className="scale-105 object-cover opacity-75 blur-[6px] max-lg:hidden" />}
      <div className="absolute inset-0 overflow-hidden lg:right-auto lg:w-[42vw] lg:[mask-image:linear-gradient(to_right,black_60%,transparent)]">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw, 45vw" className="camera-in object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black from-5% via-black/70 via-45% to-black/25 lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-l from-black/85 via-black/60 via-45% to-transparent to-70% max-lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent to-45% max-lg:hidden" />
    </div>
  )
}

/** The room they were found in, and them in it, closer now. */
function Evening({ slug, spot }: { slug: string; spot: NightSpotId }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <Image src={nightPicture(spot)} alt="" fill loading="eager" sizes="(max-width: 1023px) 180vh, 100vw" className="camera-in object-cover blur-[2px]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#2c2238] via-[#2c2238]/10 via-50% to-transparent" />
      <div className="figure-near absolute top-[9vh] left-1/2 aspect-[900/1180] h-[58vh] -translate-x-1/2 lg:top-auto lg:bottom-0 lg:left-[1vw] lg:h-[94vh] lg:translate-x-0">
        <Image src={standing(slug)} alt="" fill loading="eager" sizes="(max-width: 1023px) 120vw, 50vw" className="object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-[#2c2238] from-8% via-[#2c2238]/85 via-45% to-transparent to-72% lg:hidden" />
      <div className="absolute inset-0 bg-gradient-to-l from-[#2c2238]/90 via-[#2c2238]/65 via-45% to-transparent to-65% max-lg:hidden" />
    </div>
  )
}

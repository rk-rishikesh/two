'use client'

import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { StoryPlayer, type Shown } from '@/components/story-viewer'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { Scenery } from '@/components/ui/scenery'
import { useBonds, useSpirits, useStories, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { useNow } from '@/lib/client/time'
import { spotOf } from '@/lib/scene'
import { PLACES, spoken, townTime, weatherIn, whereIs, type PlaceId } from '@/lib/town'

/** Each new picture costs money, so a crowded place does not have everyone take one at once. */
const AT_ONCE = 2

/** What has been posted from one place today, newest first. Whoever is there now takes one while you look. */
export function PlaceStories({ place, onClose }: { place: PlaceId; onClose: () => void }) {
  const spirits = useSpirits()
  const bonds = useBonds()
  const { ready, live, storyOf, ask } = useStories()
  const spark = useSpark()
  const { open } = useOverlays()
  const { plans, scenes } = useTown()
  const router = useRouter()
  const time = townTime(new Date(useNow()))
  const { name } = PLACES[place]

  const here = spirits
    .flatMap((spirit) => {
      const doing = whereIs(spirit, time, plans)
      return doing?.place === place ? [{ spirit, doing: doing.doing }] : []
    })
    .sort((a, b) => Number(bonds.has(b.spirit.slug)) - Number(bonds.has(a.spirit.slug)))
  // The pictures that come with the app were not taken anywhere in particular.
  const posted = live
    ? spirits.flatMap((spirit) => storyOf(spirit).frames.filter((frame) => frame.at && frame.place === name).map((frame) => ({ spirit, frame }))).sort((a, b) => b.frame.at!.localeCompare(a.frame.at!))
    : here.flatMap(({ spirit }) => spirit.stories.map((frame) => ({ spirit, frame })))
  const said = scenes.filter((scene) => scene.place === place).slice(0, 3)
  const [atFirst] = useState(posted)
  const items = [...atFirst, ...posted.filter(({ frame }) => !atFirst.some((item) => item.frame.id === frame.id)).reverse()]
  const taking = here.filter(({ spirit }) => live && storyOf(spirit).state === 'making')
  const steps = items.length + (taking.length ? 1 : 0)
  const frames: Shown[] = items.map((item, step) => ({ ...item, step, steps }))

  const asked = useRef(false)
  const start = useEffectEvent(() => {
    if (!live || asked.current) return
    asked.current = true
    for (const { spirit } of here.filter((person) => storyOf(person.spirit).state === 'wanted').slice(0, AT_ONCE)) void ask(spirit.slug)
  })
  useEffect(() => start(), [live])

  const end = (
    <div className="pad-top pad-bottom absolute inset-0 flex flex-col px-5">
      <Scenery src={spotOf(place).picture} />
      <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid relative size-11 shrink-0 place-items-center self-end rounded-full bg-black/50">
        <X aria-hidden className="size-6" />
      </button>
      <div className="scroll-area relative mt-auto min-h-0 pt-6 [text-shadow:0_1px_8px_rgb(0_0_0/0.7)]">
        <p className="font-semibold text-white/85">
          {spoken(time)}, {weatherIn(time)}
        </p>
        <h2 className="mt-1 text-[2.75rem] leading-[1.02] font-bold tracking-tight text-balance">{name}</h2>
        <p role="status" className={`mt-3 text-[1.0625rem] text-white/85 ${taking.length || !ready ? 'animate-pulse' : ''}`}>
          {!ready
            ? 'Having a look…'
            : taking.length
              ? `${taking.map(({ spirit }) => spirit.name).join(' and ')} ${taking.length > 1 ? 'are' : 'is'} taking one now…`
              : here.length
                ? 'No new pictures from here right now.'
                : 'Nobody’s here right now. Try again later in the day.'}
        </p>
        <ul aria-label="Here now" className="mt-6 flex flex-col gap-4">
          {here.map(({ spirit, doing }) => (
            <li key={spirit.slug} className="flex items-center gap-3">
              <Avatar spirit={spirit} size={52} />
              <p className="min-w-0 flex-1 leading-snug">
                <span className="block font-bold">{spirit.name}</span>
                <span className="block text-sm text-white/75">{doing}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  if (bonds.has(spirit.slug)) router.push(`/inbox/${spirit.slug}`)
                  else void spark(spirit.slug)
                }}
                aria-label={bonds.has(spirit.slug) ? `Chat with ${spirit.name}` : `Say hi to ${spirit.name}`}
                className="btn btn-lit shrink-0 rounded-full px-5"
              >
                {bonds.has(spirit.slug) ? 'Chat' : 'Say hi'}
              </button>
            </li>
          ))}
        </ul>
        {said.length > 0 && (
          <section className="mt-7">
            <h3 className="text-sm font-semibold text-white/75">Overheard here</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {said.map((scene) => (
                <li key={scene.id}>
                  <button type="button" onClick={() => open({ kind: 'scene', id: scene.id })} className="line-clamp-2 w-full rounded-2xl border border-white/15 bg-black/45 px-4 py-3 text-left leading-snug backdrop-blur-md transition-colors hover:border-lit">
                    “{scene.lines[0]?.text}”
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
  return <StoryPlayer frames={frames} place={name} end={end} more={taking.length > 0} onClose={onClose} />
}

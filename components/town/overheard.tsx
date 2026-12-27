'use client'

import { BookOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Sheet, useOverlays } from '@/components/overlays'
import { ThoughtLine } from '@/components/town/thinking'
import { Stage } from '@/components/town/stage'
import { useBonds, useSpirits, useTown } from '@/lib/client/data'
import { intend } from '@/lib/client/intents'
import { useSpark } from '@/lib/client/spark'
import { markStorySeen } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { NARRATOR } from '@/lib/scene'
import { PLACES, townTime, whereIs } from '@/lib/town'
import type { TownSceneDto } from '@/lib/types'

const clock = (hour: number) => `${hour % 12 || 12}${hour < 12 ? 'am' : 'pm'}`

export const whenOf = (scene: TownSceneDto, now: number) => {
  const time = townTime(new Date(now))
  if (scene.day !== time.day) return `Yesterday, ${clock(scene.hour)}`
  return scene.hour === time.hour ? 'Just now' : `Today, ${clock(scene.hour)}`
}

/** A conversation nobody meant you to hear, and a way to ask about it. */
export function Overheard({ id, onClose }: { id: string; onClose: () => void }) {
  const { scenes, plans, tables, plots } = useTown()
  const spirits = useSpirits()
  const bonds = useBonds()
  const spark = useSpark()
  const router = useRouter()
  const { open } = useOverlays()
  const now = useNow()
  const [at, setAt] = useState(0)
  useEffect(() => markStorySeen(id), [id])
  const scene = scenes.find((item) => item.id === id) ?? plots.flatMap(({ chapters }) => chapters).find((item) => item.id === id)
  const plot = scene && plots.find(({ chapters }) => chapters.some((chapter) => chapter.id === id))
  if (!scene) {
    return (
      <Sheet label="Overheard" onClose={onClose}>
        <p className="pb-6 text-muted">That was a while ago. Nobody remembers how it went.</p>
      </Sheet>
    )
  }
  const cast = scene.who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  const place = PLACES[scene.place]
  const time = townTime(new Date(now))
  const isNow = scene.day === time.day && scene.hour === time.hour && cast.length === scene.who.length && cast.every((spirit) => whereIs(spirit, time, plans)?.place === scene.place)
  const seated = tables.some((table) => table.scene === scene.id && table.open)
  const ask = (slug: string) => {
    const other = cast.find((spirit) => spirit.slug !== slug)
    const text = `I heard you and ${other?.name ?? 'someone'} at ${place.name}. What was that about?`
    onClose()
    if (!bonds.has(slug)) return void spark(slug, text)
    intend({ slug, send: { text, kind: 'text' } })
    router.push(`/inbox/${slug}`)
  }
  return (
    <Stage
      label={`Overheard at ${place.name}`}
      place={scene.place}
      cast={cast}
      subtitle={whenOf(scene, now)}
      beats={[...scene.lines, { who: NARRATOR, text: scene.happened }]}
      at={at}
      onNext={() => setAt((current) => current + 1)}
      onClose={onClose}
      closeLabel="Close"
      top={
        <div className="flex flex-col items-start gap-3">
          {plot && (
            <button type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="flex min-h-11 w-full items-center gap-3 rounded-2xl bg-black/55 lg:w-auto px-4 py-2 text-left leading-snug backdrop-blur-md">
              <BookOpen aria-hidden className="size-5 shrink-0 text-[#ffb53d]" />
              <span className="min-w-0 flex-1">
                <span className="font-bold">{plot.title}.</span> <span className="text-white/75">Part {plot.chapters.findIndex((chapter) => chapter.id === id) + 1}</span>
              </span>
            </button>
          )}
          {(isNow || seated) && (
            <button
              type="button"
              onClick={() => {
                onClose()
                open({ kind: 'table', seat: { scene: scene.id } })
              }}
              className="btn btn-lit"
            >
              {seated ? 'Go back to them' : 'Join them'}
            </button>
          )}
        </div>
      }
    >
      <ThoughtLine about={{ scene: scene.id }} onOpen={() => open({ kind: 'thinking' })} />
      <div className="flex flex-wrap gap-3 lg:gap-4">
        {cast.map((spirit) => (
          <button key={spirit.slug} type="button" onClick={() => ask(spirit.slug)} className="btn btn-plain min-h-12 min-w-[40%] flex-1 rounded-full lg:min-h-14 lg:min-w-0 lg:text-lg">
            Ask {spirit.name}
          </button>
        ))}
      </div>
    </Stage>
  )
}

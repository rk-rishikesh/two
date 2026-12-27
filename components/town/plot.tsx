'use client'

import { useRouter } from 'next/navigation'
import { useOverlays } from '@/components/overlays'
import { Desk, Snapshot } from '@/components/town/desk'
import { Going, LATER, PARTS } from '@/components/town/going'
import { whenOf } from '@/components/town/overheard'
import { ApiFailure } from '@/lib/client/api'
import { useSpirits, useTown } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { PLACES, townTime } from '@/lib/town'
import type { PlotDto, PublicSpirit } from '@/lib/types'

export const KINDS: Record<string, string> = { love: 'Love story', wedding: 'Wedding', trouble: 'Trouble at home', feud: 'Feud', venture: 'Big plans', contest: 'Contest', whodunnit: 'Whodunnit', crossroads: 'Big decision', past: 'Old business', scheme: 'Scheme', housemates: 'Housemates', party: 'Party' }

const Snapshots = ({ who, size }: { who: PublicSpirit[]; size: string }) => (
  <span className="flex shrink-0 -space-x-3">{who.map((spirit, index) => <Snapshot key={spirit.slug} spirit={spirit} className={`${size} ${index % 2 ? 'translate-y-1.5 rotate-6' : '-rotate-4'}`} />)}</span>
)

/** One story, on a sheet lying on the table. */
export function Storyline({ id, onClose }: { id: string; onClose: () => void }) {
  const router = useRouter()
  const { clear } = useOverlays()
  const plot = useTown().plots.find((item) => item.id === id)
  return (
    <Desk label={plot?.title ?? 'A story'} onClose={onClose}>
      {plot ? (
        <Plot
          plot={plot}
          onDecide={() => {
            clear()
            router.push('/murmur')
          }}
        />
      ) : (
        <p className="slip p-6 text-lg">That story is over, and people have moved on.</p>
      )}
    </Desk>
  )
}

/** Who, what it is about, and what has happened so far in somebody's handwriting. */
function Plot({ plot, onDecide }: { plot: PlotDto; onDecide: () => void }) {
  const { tables, promise } = useTown()
  const spirits = useSpirits()
  const heard = useSeenStories()
  const { open, toast } = useOverlays()
  const now = useNow()
  const time = townTime(new Date(now))
  const { title, premise, who, chapters, next, voting, outcome, kind } = plot
  const cast = who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  return (
    <div className="pt-3">
      <article aria-label={title} className="slip taped relative p-5 sm:p-8">
        <div className="flex items-center gap-4">
          <Snapshots who={cast.slice(0, 3)} size={cast.length > 2 ? 'w-16' : 'w-[5.5rem]'} />
          <div className="min-w-0 flex-1">
            <p className="font-hand text-2xl leading-none font-bold text-[#a8321f]">{KINDS[kind] ?? 'Story'}</p>
            <h3 className="mt-1 font-head text-2xl leading-[1.1] font-extrabold text-balance">{title}</h3>
          </div>
        </div>
        <p className="mt-4 text-[1.0625rem] leading-snug">{premise}</p>
        <ol className="mt-3 divide-y divide-dashed divide-black/25 border-y border-dashed border-black/25">
          {chapters.map((chapter) => (
            <li key={chapter.id}>
              <button type="button" onClick={() => open({ kind: 'scene', id: chapter.id })} className="w-full px-1 py-2.5 text-left hover:bg-black/5">
                <span className="block text-sm italic opacity-80">
                  {whenOf(chapter, now)}, {PLACES[chapter.place].name}
                  {!heard.includes(chapter.id) && <span className="ml-2 font-bold text-[#a8321f] not-italic">New</span>}
                </span>
                <span className="block font-hand text-[1.45rem] leading-[1.1] font-semibold text-[#1f356f]">{chapter.happened}</span>
              </button>
            </li>
          ))}
        </ol>
        {next && (
          <div className="mt-3 flex items-center gap-3">
            <p className="min-w-0 flex-1 leading-snug">
              <span className="block text-sm italic opacity-80">What happens next</span>
              <span className="text-[1.0625rem] font-bold">
                {next.day === time.day ? LATER[next.part] : `Tomorrow ${next.part === 'day' ? 'afternoon' : next.part}`}, {PLACES[next.place].name}
              </span>
            </p>
            {next.day === time.day && (
              <Going
                when={PARTS.indexOf(next.part) - PARTS.indexOf(time.part)}
                table={tables.find((table) => table.plan === next.plan)}
                onGo={() => open({ kind: 'table', seat: { plan: next.plan } })}
                onPromise={(going) => promise(next.plan, going).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
              />
            )}
          </div>
        )}
        {voting && (
          <button type="button" onClick={onDecide} className="press press-dark mt-4 w-full">
            Decide how it ends
          </button>
        )}
        {outcome && <p className="stamp mt-4 -rotate-1 px-3 py-2 text-lg leading-tight">{outcome}</p>}
      </article>
    </div>
  )
}

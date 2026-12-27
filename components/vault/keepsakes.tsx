'use client'

import { Camera, X } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { post } from '@/lib/client/api'
import { threadKey, useEveryone, VAULT } from '@/lib/client/data'
import type { PublicSpirit, VaultDto, VaultLore, VaultSnap } from '@/lib/types'

/** Nothing on a line hangs quite straight. */
const TILTS = [-2.2, 1.4, -0.8, 2, -1.6, 0.9]

/** Pictures and lines you saved, pegged up across the room. The newest is first. */
export function Keepsakes({ vault }: { vault?: VaultDto }) {
  const everyone = useEveryone()
  const who = (slug: string) => everyone.find((spirit) => spirit.slug === slug)
  const kept = [...(vault?.snaps ?? []).map((snap) => ({ at: snap.savedAt, snap })), ...(vault?.lore ?? []).map((line) => ({ at: line.savedAt, line }))].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <section aria-labelledby="kept-title">
      <h2 id="kept-title" className="sr-only">
        Saved
      </h2>
      <div className="scroll-area overflow-x-auto lg:scroll-pr-[30rem]">
        <div className="relative w-max min-w-full px-6 pb-6 lg:pr-[30rem] lg:pl-10">
          <span aria-hidden className="absolute inset-x-0 top-3 h-[3px] bg-[#6d4a35]" />
          {vault && !kept.length ? (
            <ul className="flex gap-6">
              <Pegged tilt={-2}>
                <div className="snapshot flex w-44 flex-col [@media(min-width:1024px)_and_(min-height:780px)]:w-52">
                  <span className="grid aspect-[4/5] w-full place-items-center bg-[#c9d3b8] text-[#6f8468]">
                    <Camera aria-hidden className="size-14" strokeWidth={1.75} />
                  </span>
                  <p className="pt-2 font-hand text-xl leading-tight">Pictures people send you go here</p>
                </div>
              </Pegged>
              <Pegged tilt={1.6}>
                <div className="paper w-52 px-4 pt-5 pb-4 text-2xl leading-7 shadow-[0_5px_0_rgb(60_40_20/0.18)]">
                  <p>Save a line in a chat and they’ll remember it.</p>
                  <Link href="/inbox" className="mt-2 inline-flex min-h-11 items-center font-bold underline">
                    Go to your chats
                  </Link>
                </div>
              </Pegged>
            </ul>
          ) : (
            <ul aria-label="What you saved" className="flex min-h-64 gap-6">
              {kept.map((item, index) => {
                const tilt = TILTS[index % TILTS.length]
                if ('snap' in item) return <Pegged key={item.snap.id} tilt={tilt}><Picture snap={item.snap} name={who(item.snap.slug)?.name ?? ''} /></Pegged>
                const spirit = who(item.line.slug)
                return spirit && <Pegged key={item.line.id} tilt={tilt}><Line spirit={spirit} line={item.line} /></Pegged>
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

const Pegged = ({ tilt, children }: { tilt: number; children: ReactNode }) => (
  <li className="relative shrink-0 pt-5">
    <span aria-hidden className="absolute top-0 left-1/2 z-10 h-8 w-2.5 -translate-x-1/2 rounded-sm bg-[#d9a066] shadow-[2px_0_0_#a9713f]" />
    <div className="origin-top" style={{ rotate: `${tilt}deg` }}>
      {children}
    </div>
  </li>
)

function Picture({ snap, name }: { snap: VaultSnap; name: string }) {
  const { open } = useOverlays()
  const view = () =>
    open({
      kind: 'snaps',
      snaps: [
        {
          messageId: snap.id,
          snapId: snap.id,
          slug: snap.slug,
          caption: snap.caption,
          durationMs: 10_000,
          status: 'ready',
          mediaUrl: snap.mediaUrl,
          blurredUrl: null,
          opened: true,
          saved: true,
        },
      ],
    })
  return (
    <button type="button" onClick={view} className="snapshot block w-44 text-left [@media(min-width:1024px)_and_(min-height:780px)]:w-52" aria-label={`${name}: ${snap.caption}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, so it cannot go through the shared image cache */}
      <img src={snap.mediaUrl} alt="" loading="lazy" className="aspect-[4/5] w-full bg-[#d9ceb3] object-cover" />
      <span className="block truncate pt-1.5 text-center font-hand text-2xl leading-tight font-bold">{name}</span>
    </button>
  )
}

function Line({ spirit, line }: { spirit: PublicSpirit; line: VaultLore }) {
  const { mutate } = useSWRConfig()
  const { toast } = useOverlays()

  const forget = async () => {
    const without = (vault?: VaultDto) => vault && { ...vault, lore: vault.lore.filter((item) => item.id !== line.id) }
    try {
      await mutate<VaultDto>(
        VAULT,
        async (vault) => {
          await post(`/api/messages/${line.messageId}/lore`, { saved: false })
          return without(vault)
        },
        { optimisticData: (vault) => without(vault)!, rollbackOnError: true, revalidate: false },
      )
      await mutate(threadKey(spirit.slug))
    } catch {
      toast('That didn’t go through. Try again.')
    }
  }

  return (
    <div className="paper relative w-56 [@media(min-width:1024px)_and_(min-height:780px)]:w-64 px-4 pt-4 pb-3 shadow-[0_5px_0_rgb(60_40_20/0.18)]">
      <div className="flex items-center gap-2">
        <Avatar spirit={spirit} size={32} />
        <p className="min-w-0 flex-1 truncate font-sans text-sm font-bold">{line.role === 'user' ? `You told ${spirit.name}` : spirit.name}</p>
        <button type="button" onClick={forget} aria-label={`Forget: ${line.text.slice(0, 60)}`} className="-my-2 -mr-3 grid size-11 shrink-0 place-items-center rounded-full opacity-60 hover:opacity-100">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p tabIndex={line.text.length > 110 ? 0 : undefined} className="scroll-area mt-2 max-h-42 text-2xl leading-7 break-words">
        {line.text}
      </p>
    </div>
  )
}

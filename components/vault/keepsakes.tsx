'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useState } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { Backdrop, Foot, GOLD, OUTLINED } from '@/components/ui/cinema'
import { post } from '@/lib/client/api'
import { threadKey, useEveryone, VAULT } from '@/lib/client/data'
import type { VaultDto, VaultLore, VaultSnap } from '@/lib/types'

/** Pictures and lines you saved, one at a time and as large as the window. The newest is first. */
export function Keepsakes({ vault, onRetry }: { vault?: VaultDto; /** Set when it did not load. */ onRetry?: () => void }) {
  const everyone = useEveryone()
  const { open } = useOverlays()
  const forget = useForget()
  const [index, setIndex] = useState(0)
  const kept = [...(vault?.snaps ?? []).map((snap) => ({ ...snap, line: null, snap })), ...(vault?.lore ?? []).map((line) => ({ ...line, line, snap: null }))]
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .flatMap((item) => {
      const spirit = everyone.find(({ slug }) => slug === item.slug)
      return spirit ? [{ ...item, spirit }] : []
    })
  // The last one may just have been taken away.
  const at = Math.min(index, kept.length - 1)
  const item = kept[at]

  if (!item) {
    return (
      <>
        <Backdrop src="/media/places/home.webp" />
        <Foot>
          {onRetry ? (
            <>
              <h2 className="text-3xl font-bold lg:text-5xl">What you saved didn’t load.</h2>
              <button type="button" onClick={onRetry} className={`${GOLD} mt-7`}>Try again</button>
            </>
          ) : vault && (
            <>
              <h2 className="text-[2.6rem] leading-[1.05] font-bold tracking-tight lg:text-7xl">Nothing saved yet</h2>
              <p className="mt-5 text-lg text-balance lg:text-2xl">Pictures people send you and lines you save in a chat end up here.</p>
              <Link href="/inbox" className={`${GOLD} mt-7`}>Go to your chats</Link>
            </>
          )}
        </Foot>
      </>
    )
  }

  const { spirit, snap, line } = item
  const text = snap ? snap.caption : line!.text
  return (
    <>
      <AnimatePresence initial={false}>
        <Backdrop key={item.id} src={snap ? snap.mediaUrl : spirit.teaserUrl} person />
      </AnimatePresence>
      <Foot>
        {kept.length > 1 && <Steps at={at} of={kept.length} onStep={(step) => setIndex((at + step + kept.length) % kept.length)} />}
        <motion.div key={item.id} data-testid="kept" className="flex w-full flex-col items-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h2 className="font-semibold text-lit">{snap ? `${spirit.name} sent you this` : line!.role === 'user' ? `You told ${spirit.name}` : `${spirit.name} said`}</h2>
          <p tabIndex={text.length > 300 ? 0 : undefined} className={`scroll-area mt-2 max-h-[38dvh] leading-snug font-semibold text-balance break-words ${text.length > 170 ? 'text-lg lg:text-2xl' : 'text-xl lg:text-3xl'}`}>
            {text}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {snap ? <button type="button" onClick={() => open({ kind: 'snaps', snaps: [asSnap(snap)] })} className={GOLD}>See the picture</button> : <Link href={`/inbox/${spirit.slug}`} className={GOLD}>Open chat</Link>}
            {line && <button type="button" onClick={() => void forget(line)} aria-label={`Forget: ${text.slice(0, 60)}`} className={OUTLINED}>Forget it</button>}
          </div>
        </motion.div>
      </Foot>
    </>
  )
}

/** Through what was kept, one by one. */
const Steps = ({ at, of, onStep }: { at: number; of: number; onStep: (step: number) => void }) => (
  <div className="mb-3 flex items-center gap-2">
    <button type="button" onClick={() => onStep(-1)} aria-label="Newer" className={STEP}><ChevronLeft aria-hidden className="size-5" /></button>
    <span className="min-w-14 text-sm font-semibold text-white/85 tabular-nums">{at + 1} of {of}</span>
    <button type="button" onClick={() => onStep(1)} aria-label="Older" className={STEP}><ChevronRight aria-hidden className="size-5" /></button>
  </div>
)
const STEP = 'grid size-11 place-items-center rounded-full bg-black/50 backdrop-blur-md hover:text-lit'

const asSnap = (snap: VaultSnap) => ({ messageId: snap.id, snapId: snap.id, slug: snap.slug, caption: snap.caption, durationMs: 10_000, status: 'ready' as const, mediaUrl: snap.mediaUrl, blurredUrl: null, opened: true, saved: true })

function useForget() {
  const { mutate } = useSWRConfig()
  const { toast } = useOverlays()
  return async (line: VaultLore) => {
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
      await mutate(threadKey(line.slug))
    } catch {
      toast('That didn’t go through. Try again.')
    }
  }
}

'use client'

import { Bookmark, Plus, X } from 'lucide-react'
import { useMemo } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { AccountSettings } from '@/components/vault/account'
import { YourPeople } from '@/components/vault/people'
import { TasteSettings } from '@/components/vault/taste'
import { TextSettings } from '@/components/vault/texts'
import { AiSettings } from '@/components/vault/ai'
import { post } from '@/lib/client/api'
import { threadKey, useMe, useEveryone, useVault, VAULT } from '@/lib/client/data'
import { usdcValue } from '@/lib/pricing'
import type { PublicSpirit, VaultDto, VaultLore, VaultSnap } from '@/lib/types'

export function Vault() {
  const { data: vault, error, mutate } = useVault()
  const { data: me } = useMe()
  const { open } = useOverlays()
  const credits = me?.credits ?? vault?.credits

  return (
    <div className="scroll-area pad-top h-full pb-28 lg:pb-10">
     <div className="mx-auto max-w-5xl lg:px-6 lg:pt-4">
      <h1 className="px-5 text-2xl font-bold">Profile</h1>
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
      <div>

      <section aria-label="Credits" className="mt-3 flex items-end justify-between px-5">
        <p>
          <span className="block text-5xl leading-tight font-bold tabular-nums" data-testid="credits">
            {credits ?? '–'}
          </span>
          <span className="mt-2 block text-muted">{credits === undefined ? 'credits' : `credits, about ${usdcValue(credits)} USDC`}</span>
        </p>
        <button type="button" onClick={() => open({ kind: 'checkout' })} className="btn btn-plain">
          <Plus aria-hidden className="size-5" strokeWidth={2.6} /> Get credits
        </button>
      </section>

      {error && !vault ? (
        <div className="px-8 pt-14 text-center">
          <p className="text-muted">Your profile didn’t load.</p>
          <button type="button" onClick={() => mutate()} className="btn btn-quiet mt-4">
            Try again
          </button>
        </div>
      ) : (
        <LoreVault vault={vault} />
      )}

      <YourPeople />
      </div>
      <div>
      <TasteSettings />
      <AccountSettings me={me} />
      <TextSettings me={me} />
      <AiSettings me={me} />
      </div>
      </div>
     </div>
    </div>
  )
}

function LoreVault({ vault }: { vault?: VaultDto }) {
  const spirits = useEveryone()
  const byName = useMemo(() => new Map(spirits.map((spirit) => [spirit.slug, spirit])), [spirits])
  const kept = useMemo(() => {
    const groups = new Map<string, VaultLore[]>()
    for (const line of vault?.lore ?? []) groups.set(line.slug, [...(groups.get(line.slug) ?? []), line])
    return [...groups]
  }, [vault])

  return (
    <section aria-labelledby="lore-title" className="mt-9">
      <h2 id="lore-title" className="px-5 text-lg font-bold">
        Saved
      </h2>
      {vault && !vault.snaps.length && !vault.lore.length && (
        <p className="mt-1.5 px-5 text-[0.9375rem] text-muted">Pictures people send you and lines you save end up here.</p>
      )}
      {vault && vault.snaps.length > 0 && (
        <ul aria-label="Saved pictures" className="mt-3 grid grid-cols-3 gap-1 px-1">
          {vault.snaps.map((snap) => (
            <SavedSnap key={snap.id} snap={snap} name={byName.get(snap.slug)?.name ?? ''} />
          ))}
        </ul>
      )}
      {kept.map(([slug, lines]) => {
        const spirit = byName.get(slug)
        return spirit && <Remembered key={slug} spirit={spirit} lines={lines} />
      })}
    </section>
  )
}

function SavedSnap({ snap, name }: { snap: VaultSnap; name: string }) {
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
    <li>
      <button type="button" onClick={view} className="relative block aspect-[9/14] w-full overflow-hidden rounded-lg bg-card" aria-label={`${name}: ${snap.caption}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private, so it cannot go through the shared image cache */}
        <img src={snap.mediaUrl} alt="" loading="lazy" className="size-full object-cover" />
      </button>
    </li>
  )
}

function Remembered({ spirit, lines }: { spirit: PublicSpirit; lines: VaultLore[] }) {
  const { mutate } = useSWRConfig()
  const { toast } = useOverlays()

  const forget = async (line: VaultLore) => {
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
    <section aria-label={`What ${spirit.name} remembers`} className="mt-5 px-5">
      <h3 className="flex items-center gap-2.5 font-semibold">
        <Avatar spirit={spirit} size={32} /> {spirit.name} remembers
      </h3>
      <ul className="mt-2">
        {lines.map((line) => (
          <li key={line.id} className="flex items-start gap-3 border-t border-line py-2">
            <Bookmark aria-hidden className="mt-2.5 size-4 shrink-0 text-streak" fill="currentColor" />
            <p className="min-w-0 flex-1 py-1.5 leading-snug break-words">
              <span className="text-xs font-bold" style={{ color: line.role === 'user' ? 'var(--color-you)' : 'var(--color-spirit)' }}>
                {line.role === 'user' ? 'You' : spirit.name}
              </span>
              <span className="block">{line.text}</span>
            </p>
            <button type="button" onClick={() => forget(line)} aria-label={`Forget: ${line.text.slice(0, 60)}`} className="grid size-11 shrink-0 place-items-center rounded-full text-muted">
              <X aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

'use client'

import { Bookmark, Coins, Heart, Settings, UsersRound, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { Backdrop, SideButton } from '@/components/ui/cinema'
import { AccountSettings } from '@/components/vault/account'
import { AiSettings } from '@/components/vault/ai'
import { Keepsakes } from '@/components/vault/keepsakes'
import { YourPeople } from '@/components/vault/people'
import { TasteSettings } from '@/components/vault/taste'
import { TextSettings } from '@/components/vault/texts'
import { useMe, usePeople, useVault } from '@/lib/client/data'
import { usdcValue } from '@/lib/pricing'

const TABS = ['saved', 'you', 'made', 'settings'] as const
type TabId = (typeof TABS)[number]

/** You, told like everything else in town: one picture, a few things down the side, and the words at its foot. */
export function Vault() {
  const { data: vault, error, mutate } = useVault()
  const { data: me } = useMe()
  const { data: people } = usePeople()
  const { open } = useOverlays()
  const [tab, setTab] = useState<TabId>('saved')
  const credits = me?.credits ?? vault?.credits
  const saved = vault && vault.snaps.length + vault.lore.length

  const about: Record<TabId, { name: string; line: string; icon: LucideIcon }> = {
    saved: { name: 'Saved', line: saved ? `${saved} ${saved === 1 ? 'thing' : 'things'}` : 'Nothing yet', icon: Bookmark },
    you: { name: 'About you', line: 'What you’re into', icon: Heart },
    made: { name: 'Made by you', line: people?.people.length ? `${people.people.length} in town` : 'Nobody yet', icon: UsersRound },
    settings: { name: 'Settings', line: 'Texts, account, AI', icon: Settings },
  }

  return (
    <div className="absolute inset-0 overflow-clip bg-black text-white">
      <h1 className="sr-only">Profile</h1>
      <div key={tab} id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'saved' ? (
          <Keepsakes vault={vault} onRetry={error && !vault ? () => void mutate() : undefined} />
        ) : (
          <>
            <Backdrop src="/media/places/home.webp" dim />
            <div className="scroll-area over-picture absolute inset-x-0 top-40 bottom-[calc(env(safe-area-inset-bottom)+4rem)] [mask-image:linear-gradient(transparent,black_1.5rem)] lg:top-0 lg:bottom-22 lg:[mask-image:linear-gradient(transparent_4rem,black_7rem,black_calc(100%-1.5rem),transparent)]">
              <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-end px-5 pt-6 pb-8 lg:pt-28">
                {tab === 'you' && <TasteSettings />}
                {tab === 'made' && <YourPeople />}
                {tab === 'settings' && (
                  <div className="space-y-8">
                    <TextSettings me={me} />
                    <AccountSettings me={me} />
                    <AiSettings me={me} />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <div role="tablist" aria-label="Profile" className="pad-top absolute inset-x-0 top-14 flex justify-center gap-2 px-3 lg:inset-x-auto lg:inset-y-0 lg:left-8 lg:flex-col lg:gap-5 lg:pt-0">
        {TABS.map((id, index) => {
          const { name, line, icon: Icon } = about[id]
          return (
            <SideButton
              key={id}
              id={`tab-${id}`}
              role="tab"
              aria-label={name}
              aria-selected={tab === id}
              aria-controls="profile-panel"
              tabIndex={tab === id ? 0 : -1}
              on={tab === id}
              name={name}
              line={<span className="max-lg:hidden">{line}</span>}
              picture={<span className="grid size-[50px] place-items-center rounded-full bg-black/55 backdrop-blur-md"><Icon aria-hidden className="size-5.5" /></span>}
              className="max-lg:flex-1 max-lg:text-sm"
              onClick={() => setTab(id)}
              onKeyDown={(event) => {
                const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
                if (!step) return
                event.preventDefault()
                const next = TABS[(index + step + TABS.length) % TABS.length]
                setTab(next)
                document.getElementById(`tab-${next}`)?.focus()
              }}
            />
          )
        })}
      </div>

      <section aria-label="Credits" className="pad-top pointer-events-none absolute inset-x-0 top-0 flex items-center justify-end gap-2 px-3 lg:px-6 [&>*]:pointer-events-auto">
        <p className="flex min-h-11 items-center gap-2 rounded-full bg-black/50 px-4 font-semibold backdrop-blur-md">
          <Coins aria-hidden className="size-5 text-lit" />
          <span>
            <span data-testid="credits" className="tabular-nums">{credits ?? '–'}</span> credits
            {credits !== undefined && <span className="font-normal text-white/70 max-lg:hidden">, about {usdcValue(credits)} USDC</span>}
          </span>
        </p>
        <button type="button" onClick={() => open({ kind: 'checkout' })} className="btn btn-lit rounded-full px-5">Get credits</button>
      </section>
    </div>
  )
}

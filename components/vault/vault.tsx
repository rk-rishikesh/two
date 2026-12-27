'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { HomelyCard, HomelyRoom, InTheRoom, Signboard } from '@/components/ui/homely'
import { AccountSettings } from '@/components/vault/account'
import { AiSettings } from '@/components/vault/ai'
import { Friends } from '@/components/vault/friends'
import { Keepsakes } from '@/components/vault/keepsakes'
import { YourPeople } from '@/components/vault/people'
import { TasteSettings } from '@/components/vault/taste'
import { TextSettings } from '@/components/vault/texts'
import { useInbox, useMe, useVault } from '@/lib/client/data'
import { usdcValue } from '@/lib/pricing'

const TABS = [
  { id: 'you', label: 'About you' },
  { id: 'made', label: 'Made by you' },
  { id: 'settings', label: 'Settings' },
] as const
type TabId = (typeof TABS)[number]['id']

const some = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Your own room in town: what you kept is on the wall, and who you know is under it. */
export function Vault() {
  const { data: vault, error, mutate } = useVault()
  const { data: me } = useMe()
  const { rows } = useInbox()
  const things = vault ? vault.snaps.length + vault.lore.length : 0
  // Who they see in After Dark stays there.
  const known = rows?.filter((row) => !row.night)

  return (
    <HomelyRoom place="home" look="30% 50%">
      <InTheRoom>
        <Signboard title="Your place">
          {vault && known && (known.length || things ? `${some(known.length, 'person', 'people')} you know, ${some(things, 'thing', 'things')} kept` : 'You just moved in')}
        </Signboard>
        {error && !vault ? (
          <div className="slip mx-5 w-fit rounded-md px-5 py-4 lg:mx-8">
            <p>What you kept didn’t load.</p>
            <button type="button" onClick={() => mutate()} className="btn btn-quiet mt-3">
              Try again
            </button>
          </div>
        ) : (
          <Keepsakes vault={vault} />
        )}
        <Friends rows={known} />
      </InTheRoom>
      <Card credits={me?.credits ?? vault?.credits} />
    </HomelyRoom>
  )
}

function Card({ credits }: { credits?: number }) {
  const { data: me } = useMe()
  const { open } = useOverlays()
  const [tab, setTab] = useState<TabId>('you')
  return (
    <HomelyCard>
      <section aria-label="Credits" className="flex items-center gap-3.5 px-5 pt-5 lg:px-6">
        <span aria-hidden className="coin grid size-14 shrink-0 place-items-center rounded-full text-2xl font-extrabold">S</span>
        <p className="min-w-0 flex-1">
          <span className="block text-4xl leading-none font-extrabold tabular-nums" data-testid="credits">
            {credits ?? '–'}
          </span>
          <span className="mt-1 block text-sm text-muted">{credits === undefined ? 'credits' : `credits, about ${usdcValue(credits)} USDC`}</span>
        </p>
        <button type="button" onClick={() => open({ kind: 'checkout' })} className="btn btn-plain shrink-0 px-4">
          <Plus aria-hidden className="size-5" strokeWidth={2.6} /> Get credits
        </button>
      </section>

      <div role="tablist" aria-label="Profile" className="mx-5 mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-[#e2d8bf] p-1 lg:mx-6">
        {TABS.map(({ id, label }, index) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls="profile-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(event) => {
              const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              const next = TABS[(index + step + TABS.length) % TABS.length].id
              setTab(next)
              document.getElementById(`tab-${next}`)?.focus()
            }}
            className={`min-h-11 rounded-xl text-[0.9375rem] font-bold transition-colors ${tab === id ? 'bg-[#fffaf0] shadow-[0_2px_0_#c9bd9f]' : 'text-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div key={tab} id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="scroll-area space-y-8 px-5 pt-5 pb-6 lg:min-h-0 lg:flex-1 lg:px-6">
        {tab === 'you' && <TasteSettings />}
        {tab === 'made' && <YourPeople />}
        {tab === 'settings' && (
          <>
            <TextSettings me={me} />
            <AccountSettings me={me} />
            <AiSettings me={me} />
          </>
        )}
      </div>
    </HomelyCard>
  )
}

'use client'

import { Plus } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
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
    <div className="daylight homely scroll-area relative h-full lg:overflow-hidden">
      <div className="relative min-h-full lg:h-full">
        <div aria-hidden className="absolute inset-x-0 top-0 h-[46rem] overflow-hidden lg:h-full">
          <Image src="/media/places/home.webp" alt="" fill loading="eager" sizes="(max-width: 1023px) 1310px, 100vw" className="scale-[1.02] object-cover object-[30%_50%] blur-[2px]" />
        </div>

        <div className="pad-top relative isolate flex flex-col gap-5 pb-7 lg:absolute lg:inset-y-0 lg:left-0 lg:right-0 lg:justify-between lg:gap-3 lg:pt-7 lg:pb-24">
          <header className="signboard mx-5 w-fit px-5 pt-2.5 pb-3 lg:mx-8">
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-4xl">Your place</h1>
            {vault && known && (
              <p className="text-[0.9375rem] font-medium text-muted">
                {known.length || things ? `${some(known.length, 'person', 'people')} you know, ${some(things, 'thing', 'things')} kept` : 'You just moved in'}
              </p>
            )}
          </header>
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
        </div>

        <Card credits={me?.credits ?? vault?.credits} />
      </div>
    </div>
  )
}

function Card({ credits }: { credits?: number }) {
  const { data: me } = useMe()
  const { open } = useOverlays()
  const [tab, setTab] = useState<TabId>('you')
  return (
    <div className="homely-card relative flex flex-col max-lg:rounded-t-3xl max-lg:pb-28 lg:absolute lg:top-6 lg:right-6 lg:bottom-24 lg:w-[27.5rem] lg:rounded-3xl">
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
    </div>
  )
}

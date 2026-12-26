'use client'

import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { byokStore, type SavedByok } from '@/lib/client/stores'
import type { MeDto } from '@/lib/types'

const PROVIDERS = {
  openrouter: { name: 'OpenRouter', example: 'vendor/model-name' },
  together: { name: 'Together', example: 'vendor/model-name' },
  runpod: { name: 'RunPod', example: 'the model your endpoint serves' },
} as const
type ProviderId = keyof typeof PROVIDERS

const HOUSE: Record<MeDto['ai'], string> = {
  live: 'Replies come from open-weight models on Chutes, subnet 64 of Bittensor, run by third parties.',
  demo: 'No AI is connected on this server, so replies are scripted. Add your own key to talk for real.',
  off: 'No AI is connected on this server. Add your own key to chat.',
}

export function AiSettings({ me }: { me?: MeDto }) {
  const saved = byokStore.use()
  const { toast } = useOverlays()
  const [editing, setEditing] = useState(false)

  return (
    <section aria-labelledby="ai-title" className="mt-10 px-5">
      <h2 id="ai-title" className="text-lg font-bold">
        AI
      </h2>
      <p className="mt-1.5 text-[0.9375rem] text-muted">
        {saved ? `Replies come from ${saved.model} on ${PROVIDERS[saved.provider].name}, billed to your key.` : me && HOUSE[me.ai]}
      </p>
      {saved ? (
        <button
          type="button"
          onClick={() => {
            byokStore.set(null)
            toast('Key removed from this browser')
          }}
          className="btn btn-quiet mt-4 w-full"
        >
          Remove my key
        </button>
      ) : editing ? (
        <ByokForm
          onCancel={() => setEditing(false)}
          onSave={(value) => {
            byokStore.set(value)
            setEditing(false)
            toast('Saved. Your next message uses it')
          }}
        />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="btn btn-quiet mt-4 w-full">
          <KeyRound aria-hidden className="size-5" /> Use my own key
        </button>
      )}
    </section>
  )
}

function ByokForm({ onSave, onCancel }: { onSave: (value: SavedByok) => void; onCancel: () => void }) {
  const [provider, setProvider] = useState<ProviderId>('openrouter')
  return (
    <form
      className="mt-4 space-y-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const read = (name: string) => String(data.get(name) ?? '').trim()
        const shared = { apiKey: read('apiKey'), model: read('model') }
        onSave(provider === 'runpod' ? { provider, ...shared, endpointId: read('endpointId') } : { provider, ...shared })
      }}
    >
      <label className="block">
        <span className="mb-1 block text-sm text-muted">Provider</span>
        <select value={provider} onChange={(event) => setProvider(event.target.value as ProviderId)} className="field appearance-none">
          {Object.entries(PROVIDERS).map(([id, { name }]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {provider === 'runpod' && (
        <label className="block">
          <span className="mb-1 block text-sm text-muted">Endpoint ID</span>
          <input name="endpointId" required pattern="[A-Za-z0-9\-]{6,60}" autoCapitalize="none" autoComplete="off" spellCheck={false} className="field" />
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-sm text-muted">Model</span>
        <input
          name="model"
          required
          pattern="[\w.\/:@\-]{3,120}"
          placeholder={PROVIDERS[provider].example}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          className="field"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm text-muted">API key</span>
        <input name="apiKey" type="password" required minLength={8} maxLength={300} autoComplete="off" className="field" />
      </label>
      <p className="text-sm text-muted">Kept in this browser and sent along with your messages. We never store it, and our safety rules still apply.</p>
      <div className="flex gap-2.5 pt-1">
        <button type="button" onClick={onCancel} className="btn btn-quiet">
          Cancel
        </button>
        <button type="submit" className="btn btn-plain flex-1">
          Save key
        </button>
      </div>
    </form>
  )
}

'use client'

import { Check, Mail, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { ApiFailure, post } from '@/lib/client/api'
import { ME } from '@/lib/client/data'
import { linkBase, linkSolana, NoWallet, wasDeclined, type Linked } from '@/lib/client/wallet'
import type { MeDto } from '@/lib/types'

const shorten = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

export function AccountSettings({ me }: { me?: MeDto }) {
  const { mutate } = useSWRConfig()
  const { toast } = useOverlays()
  const [busy, setBusy] = useState<'BASE' | 'SOLANA' | null>(null)

  const finish = async ({ me: next, switched }: Linked) => {
    await mutate(ME, next, { revalidate: false })
    if (switched) {
      toast('Welcome back. This is your saved account')
      // A different account means different chats, credits and saved lines.
      await mutate(() => true)
    } else {
      toast('Linked. You can pick this up on any device')
    }
  }

  const link = async (chain: 'BASE' | 'SOLANA') => {
    setBusy(chain)
    try {
      await finish(await (chain === 'BASE' ? linkBase() : linkSolana()))
    } catch (error) {
      if (error instanceof NoWallet) toast('No wallet found. Open this page in your wallet app’s browser.')
      else if (!wasDeclined(error)) toast(error instanceof ApiFailure ? error.message : 'The wallet didn’t answer. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="account-title" className="mt-10 px-5">
      <h2 id="account-title" className="font-sign text-2xl font-bold">
        Account
      </h2>
      {me?.kind === 'guest' && (
        <p className="mt-1.5 text-[0.9375rem] text-muted">You’re a guest, and this browser is your only key. Link a wallet or email so you can get back in.</p>
      )}

      <div className="mt-4 space-y-2.5">
        {me?.wallet ? (
          <LinkedRow label={me.wallet.chain === 'BASE' ? 'Base wallet' : 'Solana wallet'} value={shorten(me.wallet.address)} />
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => link('BASE')} disabled={!me || busy !== null} className="btn btn-quiet px-3">
              <Wallet aria-hidden className="size-5" /> {busy === 'BASE' ? 'Waiting…' : 'Base'}
            </button>
            <button type="button" onClick={() => link('SOLANA')} disabled={!me || busy !== null} className="btn btn-quiet px-3">
              <Wallet aria-hidden className="size-5" /> {busy === 'SOLANA' ? 'Waiting…' : 'Solana'}
            </button>
          </div>
        )}
        {me?.email ? <LinkedRow label="Email" value={me.email} /> : <EmailForm disabled={!me} onLinked={finish} />}
      </div>
    </section>
  )
}

function LinkedRow({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex min-h-12 items-center gap-3 rounded-2xl bg-card px-4 py-2">
      <Check aria-hidden className="size-5 shrink-0 text-[#3ddc84]" strokeWidth={2.6} />
      <span className="text-muted">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right font-semibold">{value}</span>
    </p>
  )
}

function EmailForm({ disabled, onLinked }: { disabled: boolean; onLinked: (linked: Linked) => Promise<void> }) {
  const { toast } = useOverlays()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<{ challengeId: string; sentTo: 'console' } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      if (challenge) await onLinked(await post<Linked>('/api/auth/email', { step: 'verify', challengeId: challenge.challengeId, code }))
      else setChallenge(await post('/api/auth/email', { step: 'request', email }))
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
      if (error instanceof ApiFailure && error.code === 'challenge_expired') setChallenge(null)
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="flex gap-2">
        {challenge ? (
          <input
            key="code"
            autoFocus
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            placeholder="6-digit code"
            aria-label="6-digit code"
            className="field flex-1 tracking-[0.3em] placeholder:tracking-normal"
          />
        ) : (
          <input
            key="email"
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Email"
            className="field flex-1"
          />
        )}
        <button type="submit" disabled={disabled || busy} className="btn btn-quiet shrink-0 rounded-[14px]">
          <Mail aria-hidden className="size-5" /> {challenge ? 'Confirm' : 'Link'}
        </button>
      </div>
      {challenge && (
        <p className="mt-2 text-sm text-streak">
          No mail provider is connected yet, so the code for {email} is printed in the server’s terminal.{' '}
          <button type="button" onClick={() => setChallenge(null)} className="font-semibold underline">
            Change email
          </button>
        </p>
      )}
    </form>
  )
}

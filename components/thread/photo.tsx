'use client'

import { Camera } from 'lucide-react'
import { useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { Quiet } from '@/components/thread/message'
import { ApiFailure, post } from '@/lib/client/api'
import { INBOX, threadKey, useMe, useRefresh } from '@/lib/client/data'
import { SNAP_REQUEST_CREDITS } from '@/lib/pricing'
import type { MessageDto, SnapDto, ThreadDto } from '@/lib/types'

/** Under a reply to "send me a pic". Nothing is charged until this is tapped. */
export function PictureOffer({ message, slug, name }: { message: MessageDto; slug: string; name: string }) {
  const { open, toast } = useOverlays()
  const { data: me } = useMe()
  const { mutate, setCredits } = useRefresh()
  const [sending, setSending] = useState(false)
  if (!message.offer) return null

  const accept = async () => {
    if (me && me.credits < SNAP_REQUEST_CREDITS) return open({ kind: 'checkout', needed: SNAP_REQUEST_CREDITS })
    setSending(true)
    try {
      const { credits, message: snap } = await post<{ credits: number; message: MessageDto }>('/api/snap/generate', { slug, offer: message.id })
      await mutate<ThreadDto>(
        threadKey(slug),
        (thread) => thread && { ...thread, messages: [...thread.messages.map((item) => (item.id === message.id ? { ...item, offer: null } : item)), ...(thread.messages.some((item) => item.id === snap.id) ? [] : [snap])] },
        { revalidate: false },
      )
      await Promise.all([setCredits(credits), mutate(INBOX)])
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'insufficient_credits') open({ kind: 'checkout', needed: SNAP_REQUEST_CREDITS })
      else toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
      if (error instanceof ApiFailure && error.code === 'offer_gone') void mutate(threadKey(slug))
    } finally {
      setSending(false)
    }
  }

  return (
    <button type="button" disabled={sending} onClick={accept} aria-label={`Get ${name}’s picture for ${SNAP_REQUEST_CREDITS} credits`} className="my-1.5 ml-3 flex min-h-11 items-center gap-2 rounded-full bg-snap/20 px-4 text-[0.9375rem] font-semibold disabled:opacity-60">
      <Camera aria-hidden className="size-[1.125rem] text-snap" />
      Send it <span className="font-medium text-muted">{SNAP_REQUEST_CREDITS} credits</span>
    </button>
  )
}

/** In chats that are kept, a picture is just there, like any other message. */
export function Photo({ snap, name, onSeen }: { snap: SnapDto; name: string; onSeen: () => void }) {
  const { open } = useOverlays()
  if (snap.status === 'pending') return <Quiet pulse>{name} is taking a photo…</Quiet>
  if (snap.status === 'failed' || !snap.mediaUrl) return <Quiet>That one didn’t come out. Your credits are back.</Quiet>
  return (
    <button
      type="button"
      onClick={() => open({ kind: 'snaps', snaps: [{ ...snap, opened: true, saved: true }] })}
      aria-label={`Photo from ${name}: ${snap.caption}`}
      className="relative block aspect-[9/14] w-52 overflow-hidden rounded-[20px] rounded-bl-md bg-raised"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private, so it cannot go through the shared image cache */}
      <img src={snap.mediaUrl} alt="" onLoad={onSeen} className="size-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pt-8 pb-2.5 text-left text-sm leading-snug">{snap.caption}</span>
    </button>
  )
}

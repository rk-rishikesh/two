'use client'

import { MotionConfig } from 'motion/react'
import { useEffect, useMemo, type ReactNode } from 'react'
import { SWRConfig } from 'swr'
import { AgeQuestion } from '@/components/age-question'
import { LockedScreen } from '@/components/locked-screen'
import { NewMessage } from '@/components/new-message'
import { Onboarding } from '@/components/onboarding'
import { OverlayProvider, useOverlayOpen } from '@/components/overlays'
import { SpiritsContext, useMe, usePeople } from '@/lib/client/data'
import { enteredStore, tasteStore } from '@/lib/client/stores'
import type { PublicSpirit } from '@/lib/types'

export function AppShell({ spirits, children }: { spirits: PublicSpirit[]; children: ReactNode }) {
  return (
    <SWRConfig value={{ shouldRetryOnError: false }}>
      <MotionConfig reducedMotion="user">
        <Town spirits={spirits}>
          <div className="frame">
            <OverlayProvider>
              <AppContent>{children}</AppContent>
              <Onboarding />
              <AgeQuestion />
              <LockedScreen />
            </OverlayProvider>
          </div>
        </Town>
      </MotionConfig>
    </SWRConfig>
  )
}

/** The town's own people, which are in the page already, and then this user's. */
function Town({ spirits, children }: { spirits: PublicSpirit[]; children: ReactNode }) {
  const { data } = usePeople()
  const everyone = useMemo(() => (data?.people.length ? [...spirits, ...data.people] : spirits), [spirits, data])
  return <SpiritsContext value={everyone}>{children}</SpiritsContext>
}

function AppContent({ children }: { children: ReactNode }) {
  const entered = enteredStore.use() !== ''
  const onboarded = tasteStore.use() !== null
  const covered = useOverlayOpen()
  const { data: me } = useMe()
  useKeyboardHeight()
  useServiceWorker()
  return (
    <div className="app-content absolute inset-0" inert={!entered || !onboarded || covered || Boolean(me?.locked)}>
      {children}
      <NewMessage />
    </div>
  )
}

/** iOS lays the keyboard over the page instead of resizing it, so shrink the frame to what is visible. */
function useKeyboardHeight() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    const fit = () => {
      const keyboardUp = viewport.scale === 1 && window.innerHeight - viewport.height > 120
      if (keyboardUp) {
        root.style.setProperty('--app-height', `${viewport.height}px`)
        window.scrollTo(0, 0)
      } else {
        root.style.removeProperty('--app-height')
      }
    }
    viewport.addEventListener('resize', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      root.style.removeProperty('--app-height')
    }
  }, [])
}

function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
        // The app works without it. It only adds the offline page.
      })
    }
  }, [])
}

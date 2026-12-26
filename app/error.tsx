'use client'

import { useEffect } from 'react'

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <main className="absolute inset-0 flex flex-col items-center justify-center bg-ink px-8 text-center">
      <h1 className="font-sign text-4xl font-bold">The lights went out</h1>
      <p className="mt-3 text-muted">Something broke on our side.</p>
      <button type="button" onClick={() => retry()} className="btn btn-plain mt-7">
        Try again
      </button>
    </main>
  )
}

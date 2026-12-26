'use client'

/** Only when the root layout itself fails, so it cannot rely on any of the app's styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 20, background: '#14120f', color: '#f4efe6', fontFamily: 'system-ui, sans-serif' }}>
        <title>Spirits.world</title>
        <h1 style={{ margin: 0, fontSize: 28 }}>The lights went out</h1>
        <button type="button" onClick={() => retry()} style={{ border: 0, borderRadius: 999, padding: '14px 24px', fontSize: 16, fontWeight: 650, background: '#e9b44c', color: '#14120f' }}>
          Try again
        </button>
      </body>
    </html>
  )
}

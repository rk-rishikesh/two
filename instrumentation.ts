/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startFirstTexts } = await import('@/lib/first-texts')
    startFirstTexts()
    const { startTown } = await import('@/lib/life')
    startTown()
  }
}

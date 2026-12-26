/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { checkChutes } = await import('@/lib/llm/chutes')
    void checkChutes()
    const { startMedia } = await import('@/lib/media')
    startMedia()
    const { startFirstTexts } = await import('@/lib/first-texts')
    startFirstTexts()
    const { startTown } = await import('@/lib/life')
    startTown()
  }
}

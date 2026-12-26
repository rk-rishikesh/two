import { vi } from 'vitest'

/**
 * The test files share a database, and the books are one set for the whole town. Only the files that
 * are about them keep any: those call vi.unmock('@/lib/llm/usage').
 */
vi.mock('@/lib/llm/usage', async (original) => ({
  ...(await original<typeof import('@/lib/llm/usage')>()),
  startCall: async () => ({ onUsage: () => {}, onText: () => {}, end: async () => {} }),
  bookMedia: async () => ({ end: async () => {} }),
}))

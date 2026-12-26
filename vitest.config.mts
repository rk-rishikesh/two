import path from 'node:path'
import { defineConfig } from 'vitest/config'
import { TEST_DATABASE_URL } from './tests/helpers/database.mts'

const root = import.meta.dirname

export default defineConfig({
  resolve: {
    alias: {
      '@': root,
      // Next's guard against importing server code in the browser has no meaning in Node tests.
      'server-only': path.join(root, 'tests/helpers/empty.ts'),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          // They share one Postgres, which is often in a small Docker machine.
          testTimeout: 20_000,
          setupFiles: './tests/helpers/books.ts',
          maxWorkers: 4,
          globalSetup: './tests/helpers/database.mts',
          // Nothing here may reach a real gateway, whatever is in .env.
          env: { DATABASE_URL: TEST_DATABASE_URL, DATABASE_POOL: '4', LLM_PROVIDER: 'mock', CHUTES_API_KEY: '', HIPPIUS_BUCKET: '', HIPPIUS_ACCESS_KEY: '', HIPPIUS_SECRET_KEY: '' },
        },
      },
    ],
  },
})

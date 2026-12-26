import { defineConfig } from '@playwright/test'
import { TEST_DATABASE_URL } from './tests/helpers/database.mts'

const PORT = 3210

/** A production build on its own port and database. No key reaches it, so a test can never cost anything. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  webServer: {
    // Daily limits are counted in the database, so without the delete the tests would use them up after a few runs.
    command: `prisma migrate deploy && echo 'DELETE FROM "RateBucket"' | prisma db execute --stdin && prisma db seed && next build && next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/manifest.webmanifest`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      SESSION_SECRET: 'only-for-tests-only-for-tests',
      LLM_PROVIDER: 'mock',
      PAYMENTS_MODE: 'stub',
      CHUTES_API_KEY: '',
      HIPPIUS_BUCKET: '',
      HIPPIUS_ACCESS_KEY: '',
      HIPPIUS_SECRET_KEY: '',
    },
  },
})

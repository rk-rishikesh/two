import { defineConfig } from 'prisma/config'

// Prisma 7 no longer reads .env on its own. Real environment variables win over the file.
try {
  process.loadEnvFile('.env')
} catch {
  // No .env file: CI and production set variables directly.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // `prisma generate` runs on install, before a database exists, so this may be empty.
  datasource: { url: process.env.DATABASE_URL ?? '' },
})

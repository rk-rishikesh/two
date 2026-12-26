import { execFileSync } from 'node:child_process'

/** The tests' own database, next to the one you develop against. Created on first use. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://spirits:spirits@127.0.0.1:54330/spiritsworld_test'

export default function prepare() {
  const env = { ...process.env, DATABASE_URL: TEST_DATABASE_URL }
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env, stdio: 'pipe' })
    execFileSync('npx', ['prisma', 'db', 'seed'], { env, stdio: 'pipe' })
  } catch (error) {
    const output = String((error as { stderr?: Buffer }).stderr ?? error)
    throw new Error(`Could not prepare the test database. Is Postgres up? (docker compose up -d)\n${output}`)
  }
}

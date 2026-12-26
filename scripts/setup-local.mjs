/**
 * Everything between a fresh clone and `pnpm dev`. Safe to run again: it only adds what .env is
 * missing, and never changes a value that is there.
 */
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const run = (command, ...args) => {
  const { status } = spawnSync(command, args, { stdio: 'inherit' })
  if (status !== 0) {
    console.error(`\nStopped at: ${command} ${args.join(' ')}`)
    process.exit(status ?? 1)
  }
}

const LOCAL_DATABASE = 'postgresql://spirits:spirits@127.0.0.1:54330/spiritsworld'
const text = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
const env = parseEnv(text)
const missing = Object.entries({ DATABASE_URL: LOCAL_DATABASE, SESSION_SECRET: randomBytes(32).toString('base64url'), MEDIA_KEY: randomBytes(32).toString('base64url') }).filter(([name]) => !env[name])
if (missing.length) {
  appendFileSync('.env', `${text && !text.endsWith('\n') ? '\n' : ''}${missing.map(([name, value]) => `${name}="${value}"\n`).join('')}`)
  console.log(`Added to .env: ${missing.map(([name]) => name).join(', ')}`)
}

if ((env.DATABASE_URL || LOCAL_DATABASE) === LOCAL_DATABASE) run('docker', 'compose', 'up', '-d', '--wait')
run('npx', 'prisma', 'migrate', 'deploy')
run('npx', 'prisma', 'db', 'seed')

console.log(`\nReady. Start it with: pnpm dev${env.CHUTES_API_KEY ? '' : '\nReplies are scripted until CHUTES_API_KEY is in .env.'}`)

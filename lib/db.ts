import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '@/lib/env'
import { Prisma, PrismaClient } from '@/lib/generated/prisma/client'

const globalForDb = globalThis as unknown as { db?: PrismaClient }

function connect() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: env.databaseUrl, max: env.databasePool }) })
}

/**
 * One pool per process. The dev server reloads modules, so it is kept on globalThis, until
 * `prisma generate` makes a new class: a client from the old one does not know the new schema.
 */
export const db: PrismaClient = globalForDb.db instanceof PrismaClient ? globalForDb.db : connect()
if (process.env.NODE_ENV !== 'production') globalForDb.db = db

export type Tx = Prisma.TransactionClient

export const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'

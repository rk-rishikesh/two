import 'server-only'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { toPublic } from '@/lib/spirits'
import type { NightDto } from '@/lib/types'

/** The people of After Dark this user might like to meet, and anybody they have met already. */
export async function getNight(user: User): Promise<NightDto> {
  const people = await db.spirit.findMany({
    where: { active: true, origin: 'NIGHT', ...(user.meets.length && { OR: [{ gender: { in: user.meets } }, { matches: { some: { userId: user.id } } }] }) },
    orderBy: { sortOrder: 'asc' },
    include: { snaps: { where: { kind: 'STORY' } } },
  })
  return { people: people.map(toPublic) }
}

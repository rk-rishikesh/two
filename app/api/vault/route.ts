import { json, route } from '@/lib/http'
import { getVault } from '@/lib/lore'
import { requireUser } from '@/lib/session'

export const GET = route(async () => json(await getVault(await requireUser())))

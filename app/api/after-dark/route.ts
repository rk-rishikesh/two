import { json, route } from '@/lib/http'
import { getNight } from '@/lib/nights'
import { requireAdult } from '@/lib/session'

/** Who is in After Dark. Asked for apart from the town, so that nobody else is ever sent them. */
export const GET = route(async () => json(await getNight(await requireAdult())))

import { after } from 'next/server'
import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { answerComment, comment, getThreadPage, takeBack } from '@/lib/murmur'
import { requireAdult, requireUser } from '@/lib/session'
import type { CommentReply } from '@/lib/types'

type Context = RouteContext<'/api/murmur/[id]'>
const idOf = async ({ params }: Context) => z.uuid().parse((await params).id)

export const GET = route(async (_request: Request, context: Context) => json(await getThreadPage(await requireUser(), await idOf(context))))

/** Says something under it. The answer is written once this has been sent, and the page looks for it. */
export const POST = route(async (request: Request, context: Context) => {
  const user = await requireAdult()
  const post = await idOf(context)
  const { text, to } = await readBody(request, z.object({ text: z.string().trim().min(1).max(280), to: z.uuid().optional() }))
  const said = await comment(user, { post, to, text })
  if ('blocked' in said) return json(said satisfies CommentReply)
  after(() => answerComment(said.id))
  return json({ id: said.id, thread: await getThreadPage(user, post) } satisfies CommentReply)
})

export const DELETE = route(async (_request: Request, context: Context) => {
  await takeBack(await requireUser(), await idOf(context))
  return json({ ok: true })
})

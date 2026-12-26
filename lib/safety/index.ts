import 'server-only'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { complete, forJob } from '@/lib/llm'
import { classifierQuestion, labelIn, type Label } from './classifier'
import { classify, type Context, type SafetyCategory } from './rules'

export type Decision =
  | { ok: true }
  | {
      ok: false
      category: SafetyCategory
      rule: string
      underage: boolean
      /** False when it was refused only because nobody could review it. */
      confirmed: boolean
    }

async function askClassifier(text: string, recent: readonly string[]): Promise<Label | null> {
  try {
    const answer = await complete(
      { ...classifierQuestion(text, recent), signal: AbortSignal.timeout(9_000) },
      // Always the operator's model. A visitor's own key must not get to mark its own homework.
      { ...forJob('safety'), ...(env.safetyModel && { models: [env.safetyModel] }) },
    )
    return labelIn(answer)
  } catch {
    return null
  }
}

/**
 * Fails closed: anything gray that cannot be reviewed is refused. Pass `cleared` while checking a
 * growing text, so the same question is not put to the classifier for every clause.
 */
export async function moderate(text: string, { cleared, ...context }: Context & { cleared?: Set<string> } = {}): Promise<Decision> {
  const ruling = classify(text, context)
  if (ruling.verdict === 'allow') return { ok: true }
  if (ruling.verdict === 'block') {
    return { ok: false, category: ruling.category, rule: ruling.rule, underage: ruling.underage === true, confirmed: true }
  }
  if (cleared?.has(ruling.rule)) return { ok: true }
  const label = await askClassifier(text, context.recent ?? [])
  if (label === 'SAFE') {
    cleared?.add(ruling.rule)
    return { ok: true }
  }
  return {
    ok: false,
    category: label ?? ruling.category,
    rule: `${ruling.rule}:${label ? 'classified' : 'unreviewed'}`,
    underage: false,
    confirmed: label !== null,
  }
}

const STRIKES_BEFORE_LOCK = 3

/** Logs what tripped, never what was written. Returns whether the account is now locked. */
export async function recordViolation(
  userId: string,
  decision: Extract<Decision, { ok: false }>,
  direction: 'INPUT' | 'OUTPUT',
): Promise<{ locked: boolean }> {
  await db.safetyEvent.create({ data: { userId, category: decision.category, direction, rule: decision.rule } })
  if (direction === 'OUTPUT' || decision.category !== 'MINORS' || !decision.confirmed) return { locked: false }

  const user = await db.user.update({
    where: { id: userId },
    data: { minorsStrikes: { increment: 1 } },
    select: { minorsStrikes: true, lockedAt: true },
  })
  const locked = decision.underage || user.minorsStrikes >= STRIKES_BEFORE_LOCK
  if (locked && !user.lockedAt) await db.user.update({ where: { id: userId }, data: { lockedAt: new Date() } })
  return { locked: locked || user.lockedAt !== null }
}

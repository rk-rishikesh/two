import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { ZodError, type ZodType } from 'zod'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function json(data: object | null, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('Cache-Control', 'no-store')
  return Response.json(data, { ...init, headers })
}

function toResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    const seconds = error.extra.retryAfterSeconds
    return json(
      { error: { code: error.code, message: error.message, ...error.extra } },
      { status: error.status, headers: typeof seconds === 'number' ? { 'Retry-After': String(seconds) } : undefined },
    )
  }
  if (error instanceof ZodError) return json({ error: { code: 'bad_request', message: 'That request didn’t look right.' } }, { status: 400 })
  console.error('[api]', error)
  return json({ error: { code: 'server_error', message: 'Something broke on our side. Try again.' } }, { status: 500 })
}

/** Wraps a route handler so every failure leaves as the same JSON shape. */
export function route<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args)
    } catch (error) {
      // Next signals "this route is dynamic" by throwing. That must reach Next.
      unstable_rethrow(error)
      return toResponse(error)
    }
  }
}

export async function readBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  // Browsers cannot send JSON cross-site without a preflight, and sendBeacon sends a typed Blob.
  if (!request.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(415, 'bad_request', 'Send JSON.')
  }
  return schema.parse(await request.json().catch(() => null))
}

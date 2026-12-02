export class AppError extends Error {
  constructor(message: string, public kind: 'network' | 'stale' | 'auth' | 'other' = 'other') { super(message) }
}
interface PgErr { message?: string; code?: string; status?: number; details?: string }
/** Normalises Supabase / fetch errors so callers can decide whether a retry is safe. */
export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e
  const x = (e ?? {}) as PgErr
  const msg = x.message ?? String(e)
  if (/stale_progress/.test(msg) || x.code === '40001') return new AppError('This item was changed on another device. Latest data has been loaded.', 'stale')
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|network/i.test(msg) || x.status === 0) return new AppError('Network problem. Check your connection.', 'network')
  if (x.code === '28000' || x.status === 401 || /JWT|not_authenticated/i.test(msg)) return new AppError('Your session expired. Please sign in again.', 'auth')
  return new AppError(msg || 'Something went wrong.', 'other')
}

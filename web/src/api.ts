export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export async function api<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch('/api', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, action }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result)
    throw new ApiError(result?.error || 'Server unavailable. Check your connection.', response.status)
  return result as T
}

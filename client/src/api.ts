export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function readMessage(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('error' in value)) return undefined
  return typeof value.error === 'string' ? value.error : undefined
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  organizerKey?: string,
): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body) headers.set('Content-Type', 'application/json')
  if (organizerKey) headers.set('Authorization', `Bearer ${organizerKey}`)

  let response: Response
  try {
    response = await fetch(path, { ...options, headers })
  } catch {
    throw new Error('Could not connect to the server. Check that the API is running and try again.')
  }

  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') ?? ''
  const body: unknown = contentType.includes('application/json') ? await response.json() : undefined
  if (!response.ok) {
    throw new ApiError(
      readMessage(body) ?? `The request failed with status ${response.status}.`,
      response.status,
    )
  }
  return body as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'LQBS-Web');
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let message = 'Terjadi kesalahan saat menghubungi server.';
    let code: string | undefined;
    if (contentType.includes('application/json')) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      if (payload.error) message = payload.error;
      code = payload.code;
    }
    throw new ApiError(message, response.status, code);
  }

  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return undefined as T;
}

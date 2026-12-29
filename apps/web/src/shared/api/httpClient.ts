export class ApiHttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
  }
}

export async function parseApiErrorDetails(
  res: Response,
  fallback: string
): Promise<{ message: string; code?: string }> {
  try {
    const data = (await res.json()) as { error?: unknown; message?: unknown; code?: unknown };
    const message =
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : typeof data?.message === 'string' && data.message.trim()
          ? data.message
          : fallback;
    const code = typeof data?.code === 'string' && data.code.trim() ? data.code : undefined;
    return { message, code };
  } catch {
    return { message: fallback };
  }
}

export async function parseApiError(res: Response, fallback: string): Promise<string> {
  return (await parseApiErrorDetails(res, fallback)).message;
}

export async function readJsonOrThrow<T>(res: Response, fallbackError: string): Promise<T> {
  if (!res.ok) {
    const { message, code } = await parseApiErrorDetails(res, fallbackError);
    throw new ApiHttpError(message, res.status, code);
  }
  return (await res.json()) as T;
}

export async function parseApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
    if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  } catch {
    // ignore non-JSON error bodies
  }
  return fallback;
}

export async function readJsonOrThrow<T>(res: Response, fallbackError: string): Promise<T> {
  if (!res.ok) {
    throw new Error(await parseApiError(res, fallbackError));
  }
  return (await res.json()) as T;
}

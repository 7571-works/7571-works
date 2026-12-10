// Retry only replay-safe reads, never order execution or transaction submission.
export async function retryFetch(
  url: Parameters<typeof fetch>[0],
  init: RequestInit = {},
  options: {
    attempts?: number;
    timeoutMs?: number;
    fetcher?: typeof fetch;
    sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const attempts = options.attempts ?? 3;
  const fetcher = options.fetcher ?? fetch;
  const sleep =
    options.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 0; ; attempt++) {
    try {
      const timeout = AbortSignal.timeout(options.timeoutMs ?? 12000);
      const response = await fetcher(url, {
        ...init,
        signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      });
      if (
        ![408, 429, 502, 503, 504].includes(response.status) ||
        attempt + 1 >= attempts
      )
        return response;
      const retryAfter = Number(response.headers.get("retry-after"));
      await response.body?.cancel();
      await sleep(
        Math.min(
          3000,
          Math.max(
            500 * 2 ** attempt,
            Number.isFinite(retryAfter) ? retryAfter * 1000 : 0,
          ),
        ),
      );
    } catch (error) {
      if (init.signal?.aborted || attempt + 1 >= attempts) throw error;
      await sleep(500 * 2 ** attempt);
    }
  }
}

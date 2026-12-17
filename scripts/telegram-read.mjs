import { setTimeout as delay } from 'node:timers/promises';

// Release checks only: retries are restricted to these idempotent reads.
export async function readTelegram(method, { token, fetcher = fetch, wait = delay } = {}) {
  if (!['getMe', 'getChatMenuButton'].includes(method)) throw Error('Unsupported Telegram release check');
  const attempts = 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    let response, result;
    let failure = 'connection failed';
    try {
      response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
        signal: AbortSignal.timeout(15000),cache:'no-store',
        // Telegram accepts POST for read-only methods; bypass stale GET intermediaries after menu updates.
        ...(method==='getChatMenuButton'?{method:'POST',headers:{'Content-Type':'application/json','Cache-Control':'no-cache'},body:'{}'}:{}),
      });
    } catch { /* Never expose a request URL, error cause or token. */ }
    if (response) {
      // Authentication, rate limits and other 4xx responses need attention, not retries.
      if (response.status < 500) {
        if (!response.ok) throw Error(`Telegram ${method}: authentication or API error`);
        try { result = await response.json(); }
        catch { throw Error(`Telegram ${method}: invalid API response`); }
        if (!result.ok) throw Error(`Telegram ${method}: authentication or API error`);
        return result.result;
      }
      failure = 'service unavailable';
      // Release the response stream before issuing another request.
      try { await response.body?.cancel(); } catch { /* Best effort only. */ }
    }
    if (attempt === attempts - 1) throw Error(`Telegram ${method}: ${failure} after ${attempts} attempts`);
    await wait(500 * (attempt + 1));
  }
}

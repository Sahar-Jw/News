import { Logger } from '@nestjs/common';

let last = 0;

/** Tells a chat / monitoring webhook (ERROR_WEBHOOK_URL) about an unexpected server error, at most once a minute. Never throws. */
export function reportError(where: string, error: unknown): void {
  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url || Date.now() - last < 60_000) return;
  last = Date.now();
  // no query string, body or stack: they can carry personal data
  const text = `Server error on ${where.split('?')[0]}: ${String((error as Error)?.name ?? 'Error')} (details are in the server log)`;
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(5000) })
    .catch(() => new Logger('ErrorReport').warn('The error webhook could not be reached'));
}

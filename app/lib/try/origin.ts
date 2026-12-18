const CANONICAL = 'https://reclaimprotocol.org';

/** Absolute origin for links printed in PDFs: TRY_PUBLIC_URL, else this request's host
 *  when it is a Reclaim or local host, else the canonical site. */
export function siteOrigin(request: Request) {
  if (process.env.TRY_PUBLIC_URL) return process.env.TRY_PUBLIC_URL.replace(/\/+$/, '');
  try {
    const url = new URL(request.url);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return url.origin;
  } catch { /* Fall through to the canonical origin. */ }
  return CANONICAL;
}

// Server only: checks the Cloudflare Turnstile token that the /try widget sends.
import { TryError } from './builder';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_TOKEN_LENGTH = 2048;
/** Our key or Cloudflare is at fault, not the visitor. */
const SERVICE_ERRORS = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

/** The public site key, or undefined unless both keys are set: then there is no check. */
export function captchaSiteKey() {
  return process.env.TRY_TURNSTILE_SECRET_KEY ? process.env.TRY_TURNSTILE_SITE_KEY || undefined : undefined;
}

/** Refuses a request without a valid, unused token. If Cloudflare can't check it, the request
 *  goes on: the session limits still protect the quota. */
export async function assertHuman(request: Request) {
  if (!captchaSiteKey()) return;
  const token = request.headers.get('x-captcha-response');
  let passed = false;
  if (token && token.length <= MAX_TOKEN_LENGTH) {
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ secret: process.env.TRY_TURNSTILE_SECRET_KEY, response: token }),
        signal: AbortSignal.timeout(5_000),
      });
      const result: { success?: boolean; 'error-codes'?: string[] } = await response.json();
      const errors = result['error-codes'] ?? [];
      const unavailable = errors.some(code => SERVICE_ERRORS.includes(code));
      if (unavailable) console.error('try: captcha check unavailable, letting it through', errors);
      passed = unavailable || result.success === true;
    } catch (error) {
      console.error('try: captcha check unavailable, letting it through', error);
      passed = true;
    }
  }
  if (!passed) throw new TryError(403, 'The security check didn’t pass. Please try again.');
}

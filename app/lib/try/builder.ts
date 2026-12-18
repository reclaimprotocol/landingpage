// Server only: talks to Builder with the org secret. Never import from a client component.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ReclaimVerification, ResultVerificationError } from '@reclaimprotocol/client';
import type { AiSessionRequest } from './input';

export const BUILDER_URL = (process.env.RECLAIM_BUILDER_URL || 'https://build.reclaimprotocol.org').replace(/\/+$/, '');

/** An error whose message is safe to show the visitor. */
export class TryError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function orgSecret() {
  const secret = process.env.RECLAIM_ORG_SECRET;
  if (!secret) throw new TryError(503, 'Live verification isn’t configured on this site yet.');
  return secret;
}

async function builder<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const response = await fetch(`${BUILDER_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${orgSecret()}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    cache: 'no-store',
    signal: init.signal ?? AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let body: unknown = text;
  try { body = text ? JSON.parse(text) : null; } catch { /* Keep the text for the log. */ }
  return { status: response.status, body: body as T };
}

function problemMessage(body: unknown): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    for (const key of ['message', 'detail', 'error']) if (typeof record[key] === 'string') return record[key] as string;
  }
  return '';
}

// ─── Result listener ─────────────────────────────────────────────
// Builder clears a signed result once a webhook delivers it, and this site keeps no
// database. A pull delivery keeps its result in Builder until it is acknowledged
// (POST /verifications/callback-events/acknowledge, which this site never calls) or for
// 7 days. GET /verifications/sessions/{id}/result only reads it, so the status and report
// routes can each read the same result as often as they need. The subscription is a
// 90-second lease that only receives results while it is live, so it is renewed before
// every new session and while a visitor's browser polls for the outcome.
const RESULT_EVENTS = ['verification_success', 'verification_rejected', 'verification_error', 'verification_cancelled', 'session_expired'];
const LEASE_RENEW_MS = 30_000;
let leaseRenewedAt = 0;
/** The org the key belongs to, learned from the subscription Builder returns. */
let orgId = '';

export async function renewResultListener() {
  if (Date.now() - leaseRenewedAt < LEASE_RENEW_MS) return;
  const { status, body } = await builder('/verifications/callback-subscriptions', {
    method: 'POST', body: JSON.stringify({ deliveryMode: 'pull', events: RESULT_EVENTS }),
  });
  if (status !== 200 && status !== 201) {
    console.error('try: could not renew the result listener', status, problemMessage(body));
    throw new TryError(503, 'Verification is temporarily unavailable. Please try again in a few minutes.');
  }
  leaseRenewedAt = Date.now();
  if (typeof (body as { orgId?: unknown }).orgId === 'string') orgId = (body as { orgId: string }).orgId;
}

// ─── Visitor tokens ──────────────────────────────────────────────
// The browser that started a session gets a token bound to its session id. Polling,
// cancelling and downloading the PDF require it, so a session id alone reveals nothing.
function tokenKey() {
  return createHmac('sha256', process.env.TRY_TOKEN_SECRET || orgSecret()).update('reclaim-landing-try-token-v1').digest();
}

export function issueToken(sessionId: string) {
  return createHmac('sha256', tokenKey()).update(sessionId).digest('base64url');
}

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Checks the session id and the `Authorization: Bearer` token for it. */
export function authorize(sessionId: string, authorization: string | null) {
  if (!SESSION_ID.test(sessionId)) throw new TryError(404, 'This verification was not found.');
  const presented = Buffer.from(authorization?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? '');
  const expected = Buffer.from(issueToken(sessionId));
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    throw new TryError(401, 'This verification belongs to another browser session.');
  }
}

// ─── Rate limit ──────────────────────────────────────────────────
// Every session uses the org's quota. These limits live in each server instance's memory:
// they stop one visitor quickly. The org-wide cap below is counted by Builder.

/** The visitor's address as CloudFront saw the connection. Amplify's CloudFront overwrites
 *  `cloudfront-viewer-address` (`ip:port`) with the real peer, so a visitor can't fake it.
 *  X-Forwarded-For can't be trusted: its leading entries are whatever the visitor sent.
 *  IPv6 visitors are grouped by /64, since one connection usually holds a whole /64.
 *  Without the header (local development) every request shares one bucket. */
export function clientAddress(request: Request): string {
  const viewer = request.headers.get('cloudfront-viewer-address') ?? '';
  const ip = viewer.includes(':') ? viewer.slice(0, viewer.lastIndexOf(':')) : '';
  if (!ip) return 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '').toLowerCase()).join(':')}::/64`;
}

/** Sessions the whole deployment may start per window. Counted by Builder, so it holds
 *  across server instances. It counts every session of the org, so give the demo its own org. */
const ORG_SESSION_LIMIT = Number(process.env.TRY_SESSION_LIMIT) || 30;

/** How many sessions the org created in the window ending at `until`. Builder's funnel reads
 *  its sessions table live and accepts the org key. */
async function countOrgSessions(until: number): Promise<number> {
  if (!orgId) {
    // A lease renewed before this instance learned the org id: renew once more to read it.
    leaseRenewedAt = 0;
    await renewResultListener();
  }
  const unavailable = new TryError(503, 'Verification is temporarily unavailable. Please try again in a few minutes.');
  if (!orgId) throw unavailable;
  const query = new URLSearchParams({ mode: 'SESSION', createdAfter: new Date(until - CREATE_WINDOW_MS).toISOString(), createdBefore: new Date(until).toISOString() });
  const { status, body } = await builder<{ cohortCount?: number }>(`/orgs/${orgId}/verification-funnel?${query}`);
  if (status !== 200 || typeof body.cohortCount !== 'number') {
    console.error('try: could not count recent sessions', status, problemMessage(body));
    throw unavailable;
  }
  return body.cohortCount;
}

const orgBusy = () => new TryError(429, 'The live demo is busy right now. Please try again in a few minutes.');

/** Refuses a new session once the org has started ORG_SESSION_LIMIT in the last window.
 *  If Builder can't answer, no session starts: the quota matters more than one attempt. */
async function checkOrgSessionRate() {
  if (await countOrgSessions(Date.now() + 60_000) >= ORG_SESSION_LIMIT) throw orgBusy();
}

/** The check above can't be atomic: parallel requests may all pass it. So each new session
 *  counts the org's sessions up to and including itself, and one past the limit cancels
 *  itself. Builder doesn't charge a session that ends before sign-in, so the overshoot is
 *  free, and only the first ORG_SESSION_LIMIT sessions in a window can be used. */
async function keepWithinOrgLimit(session: BuilderSession) {
  const createdAt = Date.parse(session.createdAt ?? '');
  let over = true;
  try {
    over = await countOrgSessions((Number.isFinite(createdAt) ? createdAt : Date.now()) + 1) > ORG_SESSION_LIMIT;
  } catch (error) {
    console.error('try: could not confirm the session count; cancelling the new session', error);
  }
  if (!over) return;
  await disposeSession(session.id).catch(error => console.error('try: could not cancel a session over the limit', session.id, error));
  throw orgBusy();
}

const CREATE_LIMIT = 5;
const CREATE_WINDOW_MS = 10 * 60_000;
const MAX_TRACKED_CLIENTS = 5_000;
const recentCreates = new Map<string, number[]>();

export function checkCreateRate(client: string) {
  const now = Date.now();
  const live = (times: number[]) => times.filter(time => now - time < CREATE_WINDOW_MS);
  const busy = new TryError(429, 'The demo is busy right now. Please try again in a few minutes.');
  const recent = live(recentCreates.get(client) ?? []);
  if (recent.length >= CREATE_LIMIT) throw new TryError(429, 'You’ve started several verifications in a short time. Please wait a few minutes and try again.');
  if (!recentCreates.has(client) && recentCreates.size >= MAX_TRACKED_CLIENTS) {
    // Drop only visitors whose window has passed; when the map is full of live ones,
    // turn new visitors away rather than forgetting everyone's count.
    for (const [key, times] of recentCreates) if (!live(times).length) recentCreates.delete(key);
    if (recentCreates.size >= MAX_TRACKED_CLIENTS) throw busy;
  }
  recent.push(now);
  recentCreates.set(client, recent);
}

// ─── Sessions ────────────────────────────────────────────────────
type BuilderSession = {
  id: string;
  orgId: string;
  status: 'pending' | 'success' | 'rejected' | 'error' | 'cancelled' | 'expired';
  verificationUrl: string;
  createdAt?: string;
  expiresAt?: string;
  outcomeNote?: { label?: string; suggestions?: string[] };
};

export async function createAiSession(request: AiSessionRequest) {
  await renewResultListener();
  await checkOrgSessionRate();
  const { status, body } = await builder<BuilderSession>('/verifications/ai-sessions', { method: 'POST', body: JSON.stringify(request) });
  if (status === 201) {
    const url = new URL(body.verificationUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new TryError(502, 'Reclaim returned an invalid verification URL.');
    await keepWithinOrgLimit(body);
    return body;
  }
  const message = problemMessage(body);
  console.error('try: Builder refused the AI session', status, message);
  // 400 and 422 explain what to change in the request and never echo secrets.
  if (status === 400 || status === 422) throw new TryError(400, message || 'Reclaim can’t verify this request. Check your answers and try again.');
  if (status === 402 || status === 429) throw new TryError(429, 'The live demo has reached its verification limit for now. Please try again later.');
  throw new TryError(503, 'Verification is temporarily unavailable. Please try again in a few minutes.');
}

export async function getSession(sessionId: string) {
  const { status, body } = await builder<BuilderSession>(`/verifications/sessions/${sessionId}`);
  if (status === 404) throw new TryError(404, 'This verification was not found.');
  if (status !== 200) throw new TryError(503, 'Temporary connection problem.');
  return body;
}

/** What the AI session asked for: its sign-in page and data point names. Null when
 *  the session isn't an AI session or Builder can't be reached. */
export async function aiSessionRequest(sessionId: string): Promise<{ loginUrl: string | null; dataPoints: string[] } | null> {
  const { status, body } = await builder<{ candidates?: { loginUrl?: string }[]; dataPoints?: { name: string }[] }>(`/verifications/ai-sessions/${sessionId}`);
  if (status !== 200) return null;
  return {
    loginUrl: body.candidates?.find(candidate => candidate.loginUrl)?.loginUrl ?? null,
    dataPoints: (body.dataPoints ?? []).map(point => point.name),
  };
}

/** Keeps only the requested data points, in request order, when they are known. */
export function requestedFields(result: VerifiedResult, dataPoints: string[] | undefined): VerifiedResult {
  if (!dataPoints?.length) return result;
  const fields = dataPoints.flatMap(name => result.fields.filter(field => field.name === name));
  return fields.length ? { ...result, fields } : result;
}

/** Ends a pending session; the share page's close button uses the same route. */
export async function disposeSession(sessionId: string) {
  const response = await fetch(`${BUILDER_URL}/v/${sessionId}/dispose`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!response.ok && response.status !== 404) throw new TryError(503, 'Could not cancel. Check your connection and try again.');
}

export function failureMessage(session: BuilderSession) {
  if (session.status === 'cancelled') return 'Verification was cancelled. You can try again.';
  if (session.status === 'expired') return 'The verification expired before it finished. You can try again.';
  const note = session.outcomeNote;
  return [note?.label, note?.suggestions?.[0]].filter(Boolean).join('. ').replace(/\.\./g, '.') || 'Verification couldn’t be completed. You can try again.';
}

// ─── Verified results ────────────────────────────────────────────
export interface VerifiedField { name: string; value: string; sourceUrl: string | null; verifiedAt: string | null }
export interface VerifiedResult {
  sessionId: string;
  /** The Builder-signed result exactly as Builder stored it (JWS JSON). */
  signedResult: string;
  proofs: unknown[];
  fields: VerifiedField[];
  issuer: string;
  keyId: string | null;
}

/** The Builder session a proof was made in: builderSessionId for AI portal proofs, else reclaimSessionId. */
function proofSessionId(proof: unknown): string | undefined {
  try {
    const context = JSON.parse((proof as { claimData?: { context?: string } } | undefined)?.claimData?.context || '{}');
    const id = context.builderSessionId ?? context.reclaimSessionId;
    return typeof id === 'string' ? id : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the session's signed success result from Builder and verifies it. */
export async function fetchVerifiedResult(sessionId: string): Promise<VerifiedResult | null> {
  const { status, body } = await builder<{ items: { event: string; payload: string | null }[] }>(`/verifications/sessions/${sessionId}/result`);
  if (status !== 200) throw new TryError(503, 'Temporary connection problem.');
  const delivery = body.items.find(item => item.event === 'verification_success' && item.payload);
  if (!delivery?.payload) return null;
  return verifySignedResult(delivery.payload, sessionId);
}

/**
 * Verifies a Builder-signed result: Builder's ES256K signature from its JWKS, the session
 * binding, and every proof's attestor signatures. Only values from proofs that verify are
 * returned. Also used for results embedded in uploaded PDFs.
 */
export async function verifySignedResult(signedResult: string, sessionId?: string): Promise<VerifiedResult> {
  const reclaim = ReclaimVerification.create({ orgSecret: process.env.RECLAIM_ORG_SECRET || 'rorg_verify_only', baseUrl: BUILDER_URL });
  let outcome;
  try {
    // The session is bound below, not with `reclaimSessionId`: client 0.2.17 then requires each
    // proof's context.reclaimSessionId to match, but an AI portal proof carries the portal's
    // attestation session there and the Builder session in context.builderSessionId.
    const received = await reclaim.results.receive(signedResult, {
      trustedIssuers: [BUILDER_URL],
      jwksUrl: `${BUILDER_URL}/.well-known/jwks.json`,
      ...(process.env.RECLAIM_ORG_ETH_PRIVATE_KEY ? { orgEthPrivateKey: process.env.RECLAIM_ORG_ETH_PRIVATE_KEY } : {}),
    });
    if (received.kind !== 'result') throw new TryError(422, 'This isn’t a verification result.');
    outcome = received.result;
  } catch (error) {
    if (error instanceof TryError) throw error;
    if (error instanceof ResultVerificationError) {
      console.error('try: result verification failed', error.reason);
      if (error.retryable) throw new TryError(503, 'Temporary problem checking the proof. Please try again.');
      throw new TryError(422, `The proof didn’t verify (${error.reason}).`);
    }
    throw error;
  }
  if (sessionId && outcome.reclaimSessionId !== sessionId) throw new TryError(422, 'This result is for a different verification.');
  const proofOutcomes = outcome.proofs ?? [];
  if (!proofOutcomes.length || proofOutcomes.some(proof => !proof.proofValid)) throw new TryError(422, 'The proof didn’t verify.');
  if (proofOutcomes.some(proof => proofSessionId(proof.proof) !== outcome.reclaimSessionId)) {
    throw new TryError(422, 'The proof is for a different verification.');
  }

  const fields: VerifiedField[] = [];
  for (const proof of proofOutcomes) {
    const claim = (proof.proof as { claimData?: { parameters?: string; timestampS?: number } } | undefined)?.claimData;
    let sourceUrl: string | null = null;
    try {
      const url = new URL(JSON.parse(claim?.parameters || '{}').url);
      if (url.protocol === 'https:' || url.protocol === 'http:') sourceUrl = url.href;
    } catch { /* AI portal proofs carry no signed source URL. */ }
    const verifiedAt = claim?.timestampS ? new Date(claim.timestampS * 1000).toISOString() : null;
    for (const [name, value] of Object.entries(proof.data?.extractedParameters ?? {})) {
      if (!fields.some(field => field.name === name)) fields.push({ name, value: String(value), sourceUrl, verifiedAt });
    }
  }
  const header = jwsHeader(signedResult);
  return {
    sessionId: outcome.reclaimSessionId ?? sessionId ?? '',
    signedResult,
    proofs: proofOutcomes.map(proof => proof.proof),
    fields,
    issuer: typeof header.iss === 'string' ? header.iss : BUILDER_URL,
    keyId: typeof header.kid === 'string' ? header.kid : null,
  };
}

/** The protected header of a JWS in JSON serialization (`{ protected, payload, signature }`). */
function jwsHeader(signedResult: string): Record<string, unknown> {
  try {
    const jws = JSON.parse(signedResult);
    const encoded = jws.protected ?? jws.signatures?.[0]?.protected;
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

export function jsonError(error: unknown) {
  if (error instanceof TryError) return Response.json({ error: error.message }, { status: error.status, headers: { 'Cache-Control': 'no-store' } });
  console.error('try: unexpected error', error);
  return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
}

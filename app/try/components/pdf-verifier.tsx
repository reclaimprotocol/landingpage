'use client';

import { useRef, useState } from 'react';
import { detailLabel } from '@/app/lib/try/input';
import { SessionId } from './session-id';
import { TryIcon } from './try-icons';

type Field = { name: string; value: string; sourceUrl: string | null; verifiedAt: string | null };
type Result = { sessionId: string; issuer: string; keyId: string | null; fields: Field[] };
type State = { status: 'idle' } | { status: 'checking'; name: string } | { status: 'verified'; name: string; result: Result } | { status: 'failed'; name: string; error: string };

/** Checks an uploaded letter: the signed result attached to it, not the visible text. */
export function PdfVerifier() {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ status: 'idle' });

  async function check(file: File) {
    setState({ status: 'checking', name: file.name });
    try {
      const response = await fetch('/api/try/verify-pdf', { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: file, signal: AbortSignal.timeout(60_000) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'We couldn’t check this letter. Please try again.');
      setState({ status: 'verified', name: file.name, result: body });
    } catch (error) {
      setState({ status: 'failed', name: file.name, error: error instanceof Error && error.name !== 'TimeoutError' ? error.message : 'The check timed out. Please try again.' });
    }
  }

  return <section className="pdf-verifier" aria-labelledby="pdf-verifier-title">
    <h2 id="pdf-verifier-title">Check a letter</h2>
    <p className="pdf-verifier-intro">Upload the original PDF. We check the signed result attached to it and show only the values that verify. The PDF isn’t stored.</p>
    <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" id="pdf-upload" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void check(file); }} />
    {state.status === 'checking' ? <div className="pdf-checking"><p role="status"><span className="spinner small" /> Checking {state.name}…</p></div> : <div className="pdf-upload-actions">
      <button type="button" className="primary-button" onClick={() => input.current?.click()}><TryIcon name="upload" /> {state.status === 'idle' ? 'Upload PDF letter' : 'Check another letter'}</button>
    </div>}
    {state.status === 'failed' && <div className="pdf-upload-error" role="alert"><h3>This letter couldn’t be verified</h3><p>{state.error}</p></div>}
    {state.status === 'verified' && <div className="pdf-verified-results">
      <p className="pdf-filename">{state.name}</p>
      <h3 className="pdf-result-heading"><TryIcon name="shield" /> Signature and proofs verified</h3>
      <SessionId id={state.result.sessionId} copy={false} />
      <p>Compare these values with the letter. Only values in the signed result are shown.</p>
      <dl className="pdf-verified-fields">{state.result.fields.map(field => <div key={field.name}>
        <dt>{detailLabel(field.name)}</dt>
        <dd className="pdf-field-value">{field.value}</dd>
        <dd className="pdf-field-source">{field.sourceUrl ? <a href={field.sourceUrl} rel="noopener noreferrer nofollow">{field.sourceUrl}</a> : 'Source URL not included in the signed proof.'}</dd>
        {field.verifiedAt && <dd className="pdf-field-date">Captured {new Date(field.verifiedAt).toUTCString()}</dd>}
      </div>)}</dl>
      <details className="pdf-check-details"><summary>What was checked</summary>
        <p>Reclaim Protocol’s signature on the result, using the key published at {state.result.issuer}/.well-known/jwks.json{state.result.keyId ? <> (<code>{state.result.keyId}</code>)</> : null}; the binding of every proof to verification session <code>{state.result.sessionId}</code>; and each proof’s attestor signatures.</p>
      </details>
    </div>}
  </section>;
}

'use client';

import { useState } from 'react';
import { siteConfig } from '@/config/site';
import { buildAiSessionRequest, parseTryInput, type TryInput } from '@/app/lib/try/input';
import { TryIcon } from './try-icons';

type Answers = { goal: string; loginUrl: string; params: { name: string; isOptional: boolean }[]; guidance: string };

function curlFor(input: TryInput) {
  const body = JSON.stringify(buildAiSessionRequest(input), null, 2);
  return `curl -sS -X POST https://build.reclaimprotocol.org/verifications/ai-sessions \\
  -H "Authorization: Bearer $RECLAIM_ORG_SECRET" \\
  -H 'Content-Type: application/json' \\
  -d @- <<'JSON'
${body}
JSON`;
}

function agentInstructions(code: string) {
  return `Add a Reclaim Protocol verification to this app with Builder's AI sessions API.

1. Install the Reclaim agent tools first: ${siteConfig.agentInstallUrl}
2. On the server, create the session with this request (keep RECLAIM_ORG_SECRET server-side):

${code}

3. Send the returned verificationUrl to the user (new tab or iframe).
4. Receive the signed result on a callback subscription and verify it with @reclaimprotocol/client: reclaim.results.receive(body). Check that result.reclaimSessionId is your session and that each proof's claimData.context.builderSessionId matches it (AI proofs carry the portal's own id in context.reclaimSessionId). Read the values from the verified proofs' extractedParameters.
5. Handle verification_success, verification_rejected, verification_error, verification_cancelled and session_expired.`;
}

/** Builder integration for the current answers: the AI-session request as curl, plus
 *  instructions a coding agent can follow. Replaces the letters app's SDK route snippet. */
export function IntegrationPanel({ answers }: { answers: Answers }) {
  const [status, setStatus] = useState('');
  let code = '';
  let invalid = '';
  try {
    code = curlFor(parseTryInput(answers));
  } catch (error) {
    invalid = error instanceof Error ? error.message : 'Complete the steps above first.';
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus('Copy unavailable. Select the text and copy it.');
    }
  }

  return <div className="backend-panel">
    <div className="backend-heading">
      <h2>Run this verification from your product</h2>
      <p>Create the same AI session from your server with Builder. Your user opens the returned <code>verificationUrl</code>; your callback receives the signed result.</p>
    </div>
    <div className="agent-copy">
      <button type="button" className="secondary-button" disabled={!code} onClick={() => void copy(agentInstructions(code), 'Instructions copied. Paste them into your coding agent.')}><TryIcon name="sparkles" /> Copy instructions for a coding agent</button>
    </div>
    <div className="backend-code-toolbar"><span>POST /verifications/ai-sessions</span><button type="button" disabled={!code} onClick={() => void copy(code, 'Request copied.')}><TryIcon name="copy" width="14" height="14" /> Copy request</button></div>
    <pre className="backend-code" tabIndex={0} aria-label="Builder AI session request"><code>{code || '# Complete the steps above to see the request.'}</code></pre>
    <div className="backend-setup">
      {invalid && <p className="code-validation">{invalid}</p>}
      {status && <p className="code-copy-status" role="status">{status}</p>}
      <p>Get your org secret and add a callback subscription in <a href={siteConfig.builderUrl}>Builder</a>. Using a coding agent? Start with the <a href={siteConfig.agentInstallUrl}>agent instructions</a>.</p>
    </div>
  </div>;
}

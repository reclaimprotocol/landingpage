'use client';

import { useState } from 'react';
import { TryIcon } from './try-icons';

function highlight(json: string) {
  return json.split(/("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|\btrue\b|\bfalse\b|\bnull\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g).map((token, index) => {
    const kind = /^".*:\s*$/.test(token) ? 'json-key' : token.startsWith('"') ? 'json-string' : /^(true|false|null)$/.test(token) ? 'json-literal' : /^-?\d/.test(token) ? 'json-number' : undefined;
    return kind ? <span className={kind} key={index}>{token}</span> : token;
  });
}

export function ProofViewer({ proofs }: { proofs: unknown[] }) {
  const [copyStatus, setCopyStatus] = useState('');
  const json = JSON.stringify(proofs, null, 2);

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Copy unavailable. Select the JSON or download it.');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'reclaim-proofs.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="proof-viewer">
    <div className="proof-toolbar">
      <span><TryIcon name="code" /> proofs.json <span className="proof-count">{proofs.length} {proofs.length === 1 ? 'proof' : 'proofs'}</span></span>
      <div className="proof-actions">
        <button type="button" onClick={copy} aria-label="Copy proof JSON" title="Copy JSON"><TryIcon name={copyStatus === 'Copied' ? 'check' : 'copy'} /></button>
        <button type="button" onClick={download} aria-label="Download proof JSON" title="Download JSON"><TryIcon name="download" /></button>
      </div>
    </div>
    <pre tabIndex={0} aria-label="Verification proof JSON"><code>{highlight(json)}</code></pre>
    {copyStatus && <p className="copy-status" role="status">{copyStatus}</p>}
  </div>;
}

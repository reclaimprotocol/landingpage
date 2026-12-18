'use client';

import { useState } from 'react';
import { TryIcon } from './try-icons';

/** Shortens a session id to its first 10 characters: 01a289bd-b…. */
export function shortSessionId(id: string) {
  return id.length > 10 ? `${id.slice(0, 10)}…` : id;
}

/** A verification session id, shortened, with a button that copies the full id unless `copy` is false. */
export function SessionId({ id, copy: copyable = true }: { id: string; copy?: boolean }) {
  const [copied, setCopied] = useState<'' | 'copied' | 'failed'>('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  }
  return <p className="session-id">
    <span>Session ID</span>
    <code title={id}>{shortSessionId(id)}</code>
    {copyable && <><button type="button" onClick={() => void copy()} aria-label={`Copy session ID ${id}`}>
      <TryIcon name={copied === 'copied' ? 'check' : 'copy'} width="14" height="14" />{copied === 'copied' ? 'Copied' : 'Copy'}
    </button>
    <span className="sr-only" role="status">{copied === 'copied' ? 'Session ID copied.' : copied === 'failed' ? `Copy unavailable. The session ID is ${id}.` : ''}</span></>}
  </p>;
}

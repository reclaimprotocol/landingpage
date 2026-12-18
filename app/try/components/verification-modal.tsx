'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { siteConfig } from '@/config/site';
import { TryIcon } from './try-icons';

interface Props {
  loginUrl: string;
  verificationUrl?: string;
  notice: string;
  cancelling: boolean;
  onCancel: () => void;
}

/** Full-screen dialog hosting Builder's verification page in an iframe. Closing the
 *  iframe never counts as success: only the server-verified result does. */
export function VerificationModal({ loginUrl, verificationUrl, notice, cancelling, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState(false);
  const website = loginUrl.trim();
  const source = website ? new URL(website.includes('://') ? website : `https://${website}`) : null;
  const secureSource = source?.protocol === 'https:';
  let frameUrl: string | undefined;
  if (verificationUrl) {
    const url = new URL(verificationUrl);
    url.searchParams.set('embedded', 'true');
    frameUrl = url.href;
  }

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return <dialog ref={dialog} className="verification-modal" aria-label="Verify your information" onCancel={(event) => { event.preventDefault(); if (!cancelling) onCancel(); }}>
    <header className="verification-bar">
      <div className="try-brand verification-brand"><Image className="brand-mark" src="/reclaim-logo.png" width={26} height={26} alt="" /><span>Reclaim Protocol</span></div>
      {source ? <div className="verification-source" aria-label={`Source website: ${source.hostname}`} title={`${source.hostname} — ${secureSource ? 'HTTPS' : 'HTTP'} sign-in address`}>
        <TryIcon name={secureSource ? 'lock' : 'globe'} className={secureSource ? 'source-lock' : 'source-insecure'} />
        <span>{source.hostname}</span>
      </div> : <div className="verification-source" aria-label="The agent is finding the website"><TryIcon name="globe" /><span>Finding the website</span></div>}
      <div className="verification-bar-actions">
        <a href={siteConfig.trustUrl} target="_blank" rel="noopener noreferrer" className="verification-trust">Is this safe?</a>
        <button type="button" className="secondary-button verification-cancel" onClick={onCancel} disabled={cancelling} autoFocus>{cancelling ? 'Cancelling…' : 'Cancel'}</button>
      </div>
    </header>
    {notice && <p className="verification-notice" role="status">{notice}</p>}
    <div className="verification-frame-container">
      {!loaded && <div className="verification-loading" role="status"><span className="spinner" aria-hidden="true" /><p>{frameUrl ? 'Loading verification…' : 'Starting your agent…'}</p></div>}
      {frameUrl && <iframe
        src={frameUrl}
        title={source ? `Verify your information from ${source.hostname}` : 'Verify your information'}
        className="verification-frame"
        allow="clipboard-write"
        sandbox="allow-scripts allow-same-origin allow-forms"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
      />}
    </div>
  </dialog>;
}

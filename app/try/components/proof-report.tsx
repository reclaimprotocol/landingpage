'use client';

import { useEffect, useState } from 'react';
import { TryIcon } from './try-icons';

/** `request` names the download a result belongs to; a newer request reads as loading. */
type ReportState = { request: string; url: string; error: string };

/** Fetches the signed PDF letter with this browser's token and offers it as a download. */
export function ProofReport({ verificationId, token }: { verificationId: string; token: string }) {
  const [stored, setReport] = useState<ReportState>({ request: '', url: '', error: '' });
  const [attempt, setAttempt] = useState(0);
  const request = `${verificationId}:${token}:${attempt}`;
  const report = stored.request === request ? stored : { url: '', error: '' };

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let objectUrl = '';
    let failures = 0;
    const endpoint = `/api/try/verifications/${encodeURIComponent(verificationId)}/report`;

    async function load() {
      try {
        const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]) });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          if (response.status >= 500 && ++failures < 3) { timer = setTimeout(load, failures * 2000); return; }
          setReport({ request, url: '', error: result.error || 'The PDF could not be generated.' });
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        if (!blob.type.includes('application/pdf')) throw new Error('Invalid report response');
        objectUrl = URL.createObjectURL(blob);
        setReport({ request, url: objectUrl, error: '' });
      } catch {
        if (controller.signal.aborted) return;
        if (++failures < 3) timer = setTimeout(load, failures * 2000);
        else setReport({ request, url: '', error: 'We couldn’t prepare your letter. Check your connection and try again.' });
      }
    }

    void load();
    return () => { controller.abort(); clearTimeout(timer); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [verificationId, token, request]);

  return <div className="report-download" aria-label="Your PDF reference letter">
    {report.url ? <><a className="primary-button" href={report.url} download="reclaim-reference-letter.pdf"><TryIcon name="download" /> Download PDF <span className="free-beta-badge" aria-hidden="true">Free</span></a><p className="field-hint download-hint">Your letter is ready. It includes the signed verification result, so anyone can check it.</p></>
      : report.error ? <><p role="status" className="report-error">{report.error}</p><button type="button" className="secondary-button" onClick={() => setAttempt(value => value + 1)}>Retry PDF letter</button></>
        : <p role="status" className="report-progress"><span className="spinner small" /> Preparing your letter…</p>}
  </div>;
}

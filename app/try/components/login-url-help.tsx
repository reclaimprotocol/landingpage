'use client';

import { useEffect, useRef, useState } from 'react';
import { buildLoginHelpPrompt, loginHelpUrl, MAX_GOAL_LENGTH, type HelpProvider } from '@/app/lib/try/input';
import { TryIcon } from './try-icons';

export function LoginUrlHelp({ goal }: { goal: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const goalInput = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(goal);
  const [notice, setNotice] = useState('');
  const prompt = buildLoginHelpPrompt(draft);

  useEffect(() => {
    const element = dialog.current;
    const onClose = () => setNotice('');
    element?.addEventListener('close', onClose);
    return () => element?.removeEventListener('close', onClose);
  }, []);

  async function copyPrompt(provider?: HelpProvider) {
    try {
      await navigator.clipboard.writeText(prompt);
      setNotice(provider ? `Prompt copied. If it doesn't appear in ${provider}, paste it into a new chat.` : 'Prompt copied. Paste it into the AI chat of your choice.');
    } catch {
      setNotice('Select and copy the prompt below, then paste it into your AI chat.');
    }
  }

  return <>
    <button type="button" className="help-button" onClick={() => { setDraft(goal); setNotice(''); dialog.current?.showModal(); goalInput.current?.focus(); }}><TryIcon name="sparkles" width="15" height="15" /> Not sure? Get help from an AI</button>
    <dialog ref={dialog} className="help-dialog" aria-labelledby="help-title" aria-describedby="help-description" onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="dialog-content">
        <button type="button" className="dialog-close" aria-label="Close AI help" onClick={() => dialog.current?.close()}><TryIcon name="close" /></button>
        <h2 id="help-title">Find your sign-in page</h2>
        <p id="help-description">Ask an AI to find the official login URL.</p>
        <label htmlFor="ai-proof-goal">I want to prove that…</label>
        <textarea ref={goalInput} id="ai-proof-goal" rows={3} maxLength={MAX_GOAL_LENGTH} value={draft} onChange={(event) => { setDraft(event.target.value); setNotice(''); }} placeholder="Describe what you want someone to know." />
        <div className="ai-provider-buttons">
          {(['ChatGPT', 'Claude', 'Gemini'] as const).map(provider => draft.trim()
            ? <a key={provider} className="secondary-button" href={loginHelpUrl(provider, prompt)} target="_blank" rel="noopener noreferrer" onClick={() => { void copyPrompt(provider); }}>Get help from {provider}<TryIcon name="external" width="15" height="15" /></a>
            : <button key={provider} type="button" className="secondary-button" disabled>Get help from {provider}</button>)}
        </div>
        <p className="field-hint">Opens a new tab. Paste the copied prompt if needed—always in Gemini.</p>
        {notice && <p className="info-message" role="status">{notice}</p>}
        <details className="ai-prompt-preview" open={notice.startsWith('Select')}><summary>View or copy the prompt</summary><textarea aria-label="AI help prompt" readOnly value={prompt} rows={7} onFocus={(event) => event.target.select()} /><button type="button" className="text-button" disabled={!draft.trim()} onClick={() => { void copyPrompt(); }}>Copy prompt</button></details>
      </div>
    </dialog>
  </>;
}

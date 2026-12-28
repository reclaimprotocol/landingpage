'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { detailLabel, HELPER_PROMPT_GUIDANCE, MAX_GOAL_LENGTH, MAX_GUIDANCE_LENGTH, MAX_PARAMETERS, PARAMETER_NAME_HELP, PARAMETER_NAME_PATTERN, parameterNameError, parseGoal, parseOptionalLoginUrl, parseParams, parseTryInput } from '@/app/lib/try/input';
import { siteConfig } from '@/config/site';
import { Captcha } from './captcha';
import { TryIcon } from './try-icons';
import { ProofViewer } from './proof-viewer';
import { IntegrationPanel } from './integration-panel';
import { SessionId } from './session-id';
import { ProofReport } from './proof-report';
import { VerificationModal } from './verification-modal';

interface Parameter { id: number; name: string; isOptional: boolean; nameHint?: string }
interface Session { verificationId: string; token: string; verificationUrl: string }
interface Field { name: string; value: string }
type State =
  | { status: 'idle' }
  | { status: 'creating' }
  | { status: 'waiting'; session: Session }
  | { status: 'completed'; proofs: unknown[]; fields: Field[]; session: Session }
  | { status: 'failed'; error: string; sessionId?: string };

const requestHeaders = (session: Session) => ({ Authorization: `Bearer ${session.token}` });
const endpoint = (session: Session) => `/api/try/verifications/${encodeURIComponent(session.verificationId)}`;
const REVIEW_STEP = 4;
const STEP_COUNT = REVIEW_STEP + 1;

const subscribeNever = () => () => {};

export function VerificationWidget({ captchaSiteKey }: { captchaSiteKey?: string }) {
  // The form stays disabled until hydration (false on the server, true in the browser), so no answer is lost to a reload.
  const ready = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [loginUrl, setLoginUrl] = useState('');
  const [params, setParams] = useState<Parameter[]>([{ id: 1, name: '', isOptional: false }]);
  const [guidance, setGuidance] = useState('');
  const [goal, setGoal] = useState('');
  const [started, setStarted] = useState(false);
  const [question, setQuestion] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [state, setState] = useState<State>({ status: 'idle' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const nextId = useRef(2);
  const active = useRef<Session | null>(null);
  const generation = useRef(0);
  const submitting = useRef(false);
  const captchaToken = useRef('');
  // Counts the tries: each needs a new captcha token.
  const [tries, setTries] = useState(0);
  const lastParameter = useRef<HTMLInputElement | null>(null);
  const focusNewParameter = useRef(false);
  const waiting = state.status === 'waiting' ? state.session : null;

  useEffect(() => {
    if (ready && state.status !== 'creating' && state.status !== 'waiting') heading.current?.focus();
  }, [ready, started, question, state.status]);

  useEffect(() => {
    if (focusNewParameter.current) {
      lastParameter.current?.focus();
      focusNewParameter.current = false;
    }
  }, [params.length]);

  useEffect(() => () => {
    generation.current += 1;
    if (active.current) {
      void fetch(endpoint(active.current), { method: 'DELETE', headers: requestHeaders(active.current), keepalive: true }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!waiting || cancelling) return;
    const session = waiting;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;

    async function poll() {
      try {
        const response = await fetch(endpoint(session), {
          headers: requestHeaders(session), cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        const result = await response.json();
        if (controller.signal.aborted || active.current !== session) return;
        if (!response.ok) {
          if (response.status >= 500 || response.status === 429) throw new Error('Temporary connection problem');
          active.current = null;
          setState({ status: 'failed', error: result.error || 'This verification is no longer available. Please try again.', sessionId: session.verificationId });
          return;
        }
        failures = 0;
        setNotice(previous => previous.startsWith('Connection interrupted.') ? '' : previous);
        if (result.status === 'completed' && Array.isArray(result.proofs) && result.proofs.length) {
          active.current = null;
          setState({ status: 'completed', proofs: result.proofs, fields: Array.isArray(result.fields) ? result.fields : [], session });
          return;
        }
        if (result.status === 'failed') {
          active.current = null;
          setState({ status: 'failed', error: result.error || 'Verification was cancelled. You can try again.', sessionId: session.verificationId });
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
        failures += 1;
        setNotice('Connection interrupted. Reconnecting automatically…');
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, Math.min(2000 * 2 ** failures, 15_000));
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [waiting, cancelling]);

  function updateParameter(id: number, update: Partial<Parameter>) {
    setParams(previous => previous.map(param => param.id === id ? { ...param, ...update } : param));
    setError('');
  }

  function updateParameterName(id: number, name: string) {
    const nameHint = name ? parameterNameError(name) : '';
    updateParameter(id, nameHint ? { nameHint } : { name, nameHint: '' });
  }

  const answers = { goal, loginUrl, params: params.map(({ name, isOptional }) => ({ name: name.trim(), isOptional })), guidance };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (question < REVIEW_STEP) {
      try {
        if (question === 0) parseGoal(goal);
        if (question === 1) parseOptionalLoginUrl(loginUrl);
        if (question === 2) parseParams(answers.params);
        if (question === 3) parseTryInput(answers);
        setError('');
        setQuestion(current => current + 1);
      } catch (validationError) {
        setError(validationError instanceof Error ? validationError.message : 'Check your answer and try again.');
      }
      return;
    }
    setError('');
    setNotice('');
    try {
      parseTryInput(answers);
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Check the form and try again.');
      return;
    }
    if (captchaSiteKey && !captchaToken.current) {
      setError('Wait for the security check to finish, then try again.');
      return;
    }
    submitting.current = true;
    const attempt = ++generation.current;
    setState({ status: 'creating' });
    try {
      const response = await fetch('/api/try/verifications', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(captchaSiteKey ? { 'X-Captcha-Response': captchaToken.current } : {}) },
        body: JSON.stringify(answers), signal: AbortSignal.timeout(90_000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start verification. Please try again.');
      if (attempt !== generation.current) {
        void fetch(endpoint(result), { method: 'DELETE', headers: requestHeaders(result) }).catch(() => {});
        return;
      }
      const session: Session = result;
      const url = new URL(session.verificationUrl);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Reclaim returned an invalid verification URL.');
      active.current = session;
      setState({ status: 'waiting', session });
    } catch (startError) {
      if (attempt !== generation.current) return;
      setState({ status: 'idle' });
      setError(startError instanceof Error && startError.name !== 'TimeoutError' ? startError.message : 'The request timed out. Please try again.');
    } finally {
      setTries(count => count + 1);
      if (attempt === generation.current) submitting.current = false;
    }
  }

  async function cancel() {
    if (cancelling) return;
    if (state.status === 'creating') {
      // A late session is cancelled by the generation check in submit().
      generation.current += 1;
      submitting.current = false;
      setState({ status: 'idle' });
      setNotice('');
      setError('');
      return;
    }
    const session = active.current;
    if (!session) return;
    setCancelling(true);
    setNotice('');
    try {
      const response = await fetch(endpoint(session), { method: 'DELETE', headers: requestHeaders(session), signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error('Unable to cancel');
      if (active.current !== session) return;
      generation.current += 1;
      active.current = null;
      setState({ status: 'idle' });
      setNotice('');
      setError('');
    } catch {
      setNotice('Could not cancel. Check your connection and try again.');
    } finally {
      setCancelling(false);
    }
  }

  function reset() {
    setQuestion(0);
    setState({ status: 'idle' });
    setNotice('');
    setError('');
  }

  function skipWebsite() {
    setLoginUrl('');
    setError('');
    setQuestion(2);
  }

  function editQuestion(index: number) {
    setQuestion(index);
    setError('');
  }

  const detailNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(params.map(param => param.name.trim()).filter(Boolean));
  let website = loginUrl.trim();
  try { if (website) website = new URL(website.includes('://') ? website : `https://${website}`).hostname; } catch { /* Validated before the instructions step. */ }
  const titles = ['What would you like to prove?', 'Which website has this information?', 'What should your letter include?', 'How should the agent find these details?', 'Confirm your details'];
  const descriptions = [
    'An agent will generate a verification letter for you.',
    'Add the sign-in page if you know it. Skip this step and the agent will find the website.',
    'Name the details using camelCase, like fullName or residentialAddress.',
    `Give the agent instructions on how to find ${detailNames}${website ? ` on ${website}` : ''}. Describe any menus or pages to open.`,
    '',
  ];

  return <div className="playground-layout">
    <section className="widget" aria-label="Create a verified letter">
      {!started && state.status === 'idle' && <div className="try-intro">
        <span className="question-count">Example · Builder AI sessions</span>
        <h1 ref={heading} tabIndex={-1}>Prove a detail from any online account, and share it as a letter</h1>
        <p className="intro-lede">This is a working example of an <strong>AI session</strong> on <a href={siteConfig.builderUrl} target="_blank" rel="noopener noreferrer">Reclaim Builder</a>. You say what you want to prove, then sign in to the website that holds it. An AI agent finds the details, and Reclaim Protocol creates cryptographic proofs of them. Reclaim never sees your password.</p>
        <p className="intro-tldr"><strong>TL;DR</strong> Prove a detail from an account you sign in to, get a signed PDF letter, and let anyone check it on this site.</p>
        <ol className="intro-steps">
          <li><span><strong>Describe the claim.</strong> For example, an active membership, your current employer or an account balance.</span></li>
          <li><span><strong>Sign in and let the agent work.</strong> The agent opens the right pages and picks out the details you asked for.</span></li>
          <li><span><strong>Download a verified letter.</strong> A PDF addressed “To whom it may concern”, with the signed result attached.</span></li>
          <li><span><strong>Send it to anyone.</strong> They upload the PDF on this site to check the signature and see the verified values.</span></li>
        </ol>
        <p className="intro-note">Use it to show a landlord, employer or service a fact about yourself without sending screenshots, which are easy to fake. If you build products, you can add the same flow to yours with the AI sessions API.</p>
        <div className="intro-actions">
          <button type="button" className="primary-button" disabled={!ready} onClick={() => { setStarted(true); window.scrollTo({ top: 0 }); }}>Create a letter <TryIcon name="arrow" /></button>
          <Link className="secondary-button" href="/try/verify"><TryIcon name="upload" /> Verify a letter</Link>
        </div>
        <p className="intro-more">AI sessions are one way to use Reclaim. There are more: providers for popular websites, zkFetch for proving data your own server fetches, and ready-made solutions for <Link href="/solutions/hiring">hiring checks</Link>, <Link href="/solutions/student-discounts">student discounts</Link>, <Link href="/solutions/government">government services</Link> and <Link href="/status-match">status match</Link>. <a href={siteConfig.docsUrl} target="_blank" rel="noopener noreferrer">Read the docs</a> or <a href={siteConfig.builderUrl} target="_blank" rel="noopener noreferrer">open Builder</a>.</p>
      </div>}

      {started && (state.status === 'idle' || state.status === 'creating') && <form onSubmit={submit} className="verification-form" noValidate>
        <div className="form-heading"><span className="question-count">Step {question + 1} of {STEP_COUNT}</span><h1 ref={heading} tabIndex={-1}>{titles[question]}</h1>{descriptions[question] && <p>{descriptions[question]}</p>}</div>
        <fieldset disabled={!ready || state.status === 'creating'}>
          {question === 0 && <div className="question-body field-group">
            <label className="sr-only" htmlFor="proof-goal">I want to prove that…</label>
            <textarea id="proof-goal" rows={3} maxLength={MAX_GOAL_LENGTH} placeholder="e.g. I have an active professional membership." value={goal} onChange={(event) => { setGoal(event.target.value); setError(''); }} aria-invalid={Boolean(error)} />
          </div>}

          {question === 1 && <div className="question-body field-group">
            <div className="field-label-row"><label htmlFor="login-url">Website sign-in address</label><span className="optional-label">Optional</span></div>
            <div className="input-with-icon"><TryIcon name="globe" /><input id="login-url" name="loginUrl" type="text" inputMode="url" autoComplete="url" placeholder="https://example.com/login" value={loginUrl} onChange={(event) => { setLoginUrl(event.target.value); setError(''); }} aria-invalid={Boolean(error)} /></div>
          </div>}

          {question === 2 && <div className="question-body">
            <div className="field-group parameter-group">
              <label className="sr-only" htmlFor={`parameter-${params[0].id}`}>Details to include</label>
              <div className="parameters">
                {params.map((param, index) => <div className="parameter-row" key={param.id}>
                  <input ref={index === params.length - 1 ? lastParameter : undefined} id={`parameter-${param.id}`} aria-label={`Detail ${index + 1} name`} aria-describedby={param.nameHint ? `parameter-hint-${param.id}` : undefined} placeholder={index === 0 ? 'e.g. fullName' : 'e.g. residentialAddress'} value={param.name} required maxLength={64} pattern={PARAMETER_NAME_PATTERN.source} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(event) => updateParameterName(param.id, event.target.value)} onPaste={(event) => {
                    if (/[^A-Za-z0-9]/.test(event.clipboardData.getData('text'))) {
                      event.preventDefault();
                      updateParameter(param.id, { nameHint: PARAMETER_NAME_HELP });
                    }
                  }} />
                  <select aria-label={`Detail ${index + 1} requirement`} value={param.isOptional ? 'optional' : 'required'} onChange={(event) => updateParameter(param.id, { isOptional: event.target.value === 'optional' })}><option value="required">Required</option><option value="optional">Optional</option></select>
                  <button className="remove-parameter" type="button" disabled={params.length === 1} aria-label={`Remove detail ${index + 1}`} title="Remove detail" onClick={() => { setParams(previous => previous.filter(item => item.id !== param.id)); setError(''); }}><TryIcon name="close" width="17" height="17" /></button>
                  {param.nameHint && <p className="field-hint parameter-name-hint" id={`parameter-hint-${param.id}`} role="status">{param.nameHint}</p>}
                </div>)}
              </div>
              <button className="add-parameter" type="button" disabled={params.length >= MAX_PARAMETERS} onClick={() => {
                focusNewParameter.current = true;
                const id = nextId.current++;
                setParams(previous => [...previous, { id, name: '', isOptional: false }]);
              }}><TryIcon name="plus" width="17" height="17" /> Add detail</button>
              <p className="field-hint">Required details must be found. Optional ones can be skipped.</p>
            </div>
          </div>}

          {question === 3 && <div className="question-body field-group">
            <div className="field-label-row"><label htmlFor="helper-prompt">Instructions for the agent</label><span className="optional-label">Optional</span></div>
            <textarea id="helper-prompt" aria-describedby="helper-prompt-guidance" placeholder={`e.g. Open Account → Profile. ${params[0].name || 'The detail'} is shown under your name.`} rows={4} maxLength={MAX_GUIDANCE_LENGTH} value={guidance} onChange={(event) => { setGuidance(event.target.value); setError(''); }} aria-invalid={Boolean(error)} />
            <p id="helper-prompt-guidance" className="field-hint">{HELPER_PROMPT_GUIDANCE}</p>
          </div>}

          {question === REVIEW_STEP && <>
            <dl className="answer-review">
              <div><dt>What you want to prove</dt><dd>{goal}</dd><button type="button" onClick={() => editQuestion(0)} aria-label="Edit what you want to prove">Edit</button></div>
              <div><dt>Website</dt><dd>{loginUrl.trim() || 'The agent will find it'}</dd><button type="button" onClick={() => editQuestion(1)} aria-label="Edit website">Edit</button></div>
              <div><dt>Details</dt><dd>{params.map(param => `${param.name} (${param.isOptional ? 'optional' : 'required'})`).join(', ')}</dd><button type="button" onClick={() => editQuestion(2)} aria-label="Edit details">Edit</button></div>
              <div><dt>Instructions for the agent</dt><dd className="review-guidance">{guidance.trim() || 'None'}</dd><button type="button" onClick={() => editQuestion(3)} aria-label="Edit agent instructions">Edit</button></div>
            </dl>
            {captchaSiteKey && <Captcha key={tries} siteKey={captchaSiteKey} onToken={token => { captchaToken.current = token; }} onError={setError} />}
            <button type="submit" className="primary-button start-button" disabled={!ready || state.status === 'creating'}>{state.status === 'creating' ? <><span className="spinner small" /> Starting verification…</> : <>Start verification <TryIcon name="arrow" /></>}</button>
            <details className="developer-tools integration-teaser"><summary>Integrating on a website?</summary><IntegrationPanel answers={answers} /></details>
          </>}
        </fieldset>
        {error && <div className="error-message" role="alert">{error}</div>}
        <div className="question-navigation">
          <button type="button" className="back-button" disabled={state.status === 'creating'} onClick={() => question > 0 ? editQuestion(question - 1) : setStarted(false)}>← Back</button>
          {question === 1 && <button type="button" className="secondary-button skip-button" disabled={!ready} onClick={skipWebsite}>Skip</button>}
          {question < REVIEW_STEP && <button type="submit" className="primary-button" disabled={!ready}>Continue <TryIcon name="arrow" /></button>}
        </div>
      </form>}

      {(state.status === 'creating' || state.status === 'waiting') && <VerificationModal
        loginUrl={loginUrl}
        verificationUrl={state.status === 'waiting' ? state.session.verificationUrl : undefined}
        notice={notice}
        cancelling={cancelling}
        onCancel={() => void cancel()}
      />}

      {state.status === 'completed' && <div className="result-panel completed-panel">
        <div className="success-icon"><TryIcon name="check" width="26" height="26" /></div>
        <h1 ref={heading} tabIndex={-1} role="status">Your details are verified</h1>
        {state.fields.length > 0 && <dl className="verified-fields">{state.fields.map(field => <div key={field.name}><dt>{detailLabel(field.name)}</dt><dd>{field.value}</dd></div>)}</dl>}
        <SessionId id={state.session.verificationId} />
        <div className="completed-choices">
          <ProofReport verificationId={state.session.verificationId} token={state.session.token} />
        </div>
        <details className="completed-integration"><summary>Integrate in website</summary><IntegrationPanel answers={answers} /></details>
        <details className="proof-details"><summary>View supporting proof</summary><ProofViewer proofs={state.proofs} /></details>
        <button type="button" className="text-button start-another" onClick={reset}>Create another letter</button>
      </div>}

      {state.status === 'failed' && <div className="result-panel failed-panel">
        <div className="failure-icon"><TryIcon name="close" width="26" height="26" /></div>
        <h1 ref={heading} tabIndex={-1}>Verification couldn’t be completed</h1>
        <p role="alert">{state.error}</p>
        {state.sessionId && <SessionId id={state.sessionId} />}
        <button type="button" className="primary-button" onClick={() => { setState({ status: 'idle' }); setError(''); setNotice(''); }}>Back to your details <TryIcon name="arrow" /></button>
      </div>}
    </section>
  </div>;
}

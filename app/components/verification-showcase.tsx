'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Icon from './icons';

/** How long each step stays on screen while the walkthrough plays. */
const STEP_MS = 5000;

const steps = [
  {
    label: 'Source',
    title: 'Choose the source',
    description: 'In this example, user is verifying their employment. We will use Rippling as the source.',
    image: '/showcase/employment/select-source.png',
    alt: 'Employment verification request with country, employer, and Rippling selected as the source.',
  },
  {
    label: 'Connect',
    title: 'Open a verification session.',
    description: 'Reclaim Protocol starts a secure browser session where the user can open the Source website.',
    image: '/showcase/employment/connect.png',
    alt: 'Verification session opening with a message that the process should only take a few seconds.',
  },
  {
    label: 'Email',
    title: 'Login into the source',
    description: 'User is presented with the Source\'s login page, not a third party phishing widget.',
    image: '/showcase/employment/enter-email.png',
    alt: 'Rippling sign-in page showing the email field and Continue button.',
  },
  {
    label: 'Sign in',
    title: 'Finish signing in.',
    description: 'User signs in, but the credentials are never accessible to Reclaim Protocol.',
    image: '/showcase/employment/sign-in.png',
    alt: 'Rippling password screen with the password masked while sign-in completes.',
  },
  {
    label: 'Verify',
    title: 'Verify cryptographically',
    description: 'Reclaim Protocol verifies the information and binds it to a cryptographic proof making it impossible for fraud',
    image: '/showcase/employment/verify.png',
    alt: 'Verification session processing the employment check after sign-in.',
  },
  {
    label: 'Result',
    title: 'See the verified result.',
    description: 'Any data you request will be returned in the form of an API callback along with an audit trail',
    image: '/showcase/employment/completed.png',
    alt: 'Completed employment verification showing verified name, employer, designation, joining year, and account identifier.',
  },
];

const reducedMotion = '(prefers-reduced-motion: reduce)';
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export default function VerificationShowcase() {
  const [selected, setSelected] = useState(0);
  // Moving content doesn't start on its own for people who asked for less motion.
  const prefersReducedMotion = useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(reducedMotion).matches, () => false);
  // Pause and Play set the visitor's choice; hover, focus and scrolling away only hold it.
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = choice ?? !prefersReducedMotion;
  const [held, setHeld] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const rootRef = useRef<HTMLElement>(null);
  const step = steps[selected];
  const running = playing && !held && onScreen;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Bumped on every move, so even re-selecting the current step restarts its timer.
  const [round, setRound] = useState(0);
  const goTo = (index: number) => {
    setSelected((index + steps.length) % steps.length);
    setRound(value => value + 1);
  };

  return <section ref={rootRef} className="verification-showcase" aria-label="Employment verification walkthrough" aria-roledescription="carousel" style={{ '--showcase-step-ms': `${STEP_MS}ms` } as React.CSSProperties}>
    <div className="showcase-topline mono"><span><span className="dot" /> EMPLOYMENT VERIFICATION</span><span>PRODUCT WALKTHROUGH</span></div>
    <div className="showcase-window" data-running={running} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}>
      <ol className="showcase-steps" aria-label="Walkthrough steps">
        {steps.map((item, index) => <li key={item.label}><button type="button" aria-label={`Step ${index + 1}: ${item.title}`} aria-pressed={selected === index} aria-controls="employment-showcase-panel" data-done={index < selected} onClick={() => goTo(index)}>
          <span className="showcase-step-number mono">{String(index + 1).padStart(2, '0')}</span><span>{item.label}</span>
          {/* The active step's bar fills over STEP_MS; when it ends, the walkthrough moves on. */}
          {selected === index && playing ? <span key={round} className="showcase-progress" aria-hidden="true" onAnimationEnd={() => goTo(selected + 1)} /> : null}
        </button></li>)}
      </ol>
      <figure id="employment-showcase-panel" className="showcase-panel">
        <div className="showcase-screen">
          {steps.map((item, index) => <Image key={item.image} src={item.image} alt={index === selected ? item.alt : ''} aria-hidden={index !== selected} className={index === selected ? 'is-active' : undefined} fill unoptimized loading={index === 0 ? 'eager' : 'lazy'} />)}
        </div>
        <figcaption key={selected} className="showcase-caption" aria-live={running ? 'off' : 'polite'} aria-atomic="true"><p className="mono">STEP {String(selected + 1).padStart(2, '0')} OF {String(steps.length).padStart(2, '0')}</p><h2>{step.title}</h2><p>{step.description}</p></figcaption>
      </figure>
      <div className="showcase-controls">
        <button type="button" className="showcase-previous" onClick={() => goTo(selected - 1)}><span aria-hidden="true">←</span> Previous</button>
        <button type="button" className="showcase-toggle" onClick={() => setChoice(!playing)}>{playing ? <><span className="showcase-pause-icon" aria-hidden="true" /> Pause</> : <><span className="showcase-play-icon" aria-hidden="true" /> Play</>}</button>
        <button type="button" className="showcase-next" onClick={() => goTo(selected + 1)}>Next <Icon name="arrow" size={15} /></button>
      </div>
    </div>
  </section>;
}

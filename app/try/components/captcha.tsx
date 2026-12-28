'use client';

import { useEffect, useRef } from 'react';

interface Turnstile {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window { turnstile?: Turnstile }
}

// Cloudflare doesn't allow self-hosting this file.
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let script: Promise<void> | undefined;

function loadScript() {
  script ??= new Promise<void>((resolve, reject) => {
    const element = document.createElement('script');
    element.src = SCRIPT_URL;
    element.onload = () => resolve();
    element.onerror = () => {
      script = undefined;
      reject(new Error('The security check couldn’t load. Turn off your ad blocker for this page, or try another browser.'));
    };
    document.head.append(element);
  });
  return script;
}

interface Props {
  siteKey: string;
  /** Gets each new token, and '' when one expires. */
  onToken: (token: string) => void;
  onError: (message: string) => void;
}

/** Cloudflare Turnstile. A token works once, so give this a new `key` after each use. */
export function Captcha({ siteKey, onToken, onError }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onToken, onError });
  useEffect(() => { handlers.current = { onToken, onError }; });

  useEffect(() => {
    let widget: string | undefined;
    let removed = false;
    loadScript().then(() => {
      if (removed || !box.current) return;
      widget = window.turnstile?.render(box.current, {
        sitekey: siteKey, action: 'try', theme: 'light', size: 'flexible', 'response-field': false,
        callback: (token: string) => handlers.current.onToken(token),
        'expired-callback': () => handlers.current.onToken(''),
      });
    }, (error: Error) => { if (!removed) handlers.current.onError(error.message); });
    return () => {
      removed = true;
      handlers.current.onToken('');
      if (widget) window.turnstile?.remove(widget);
    };
  }, [siteKey]);

  return <div ref={box} className="captcha" />;
}

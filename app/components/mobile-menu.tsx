'use client';

import { useEffect, useRef, type ReactNode } from 'react';

// A <details> menu stays open after a link inside it is followed, which is
// visible for same-page anchors (/#pricing) and client-side navigation.
// Close it on any link click, on Escape, and on a tap outside it.
export default function MobileMenu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => { if (ref.current) ref.current.open = false; };
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && ref.current?.open) {
        close();
        ref.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return <details ref={ref} className="mobile-menu" onClick={(event) => {
    if ((event.target as HTMLElement).closest('a') && ref.current) ref.current.open = false;
  }}>
    <summary>Menu <span aria-hidden="true">＋</span></summary>
    <nav aria-label="Mobile navigation">{children}</nav>
  </details>;
}

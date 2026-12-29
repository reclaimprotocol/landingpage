'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { setAnalyticsPath, startAnalytics } from '../lib/analytics';

export default function Analytics() {
  const pathname = usePathname();
  useEffect(() => {
    setAnalyticsPath(pathname);
    startAnalytics();
  }, [pathname]);
  return null;
}

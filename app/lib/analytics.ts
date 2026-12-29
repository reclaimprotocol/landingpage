import type { PostHog } from 'posthog-js';
import { analyticsConfig } from '@/config/site';
import { readCampaign } from './measurement';

// Ad-network click IDs and Google's cross-domain parameter: opaque tokens that attribution needs.
const clickIds = ['gclid', 'gbraid', 'wbraid', 'dclid', 'fbclid', 'msclkid', 'ttclid', 'twclid', 'li_fat_id', '_gl'];

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

let started = false;

/**
 * Google Analytics and PostHog, on the production site only. Both keep their visitor ID in a cookie on
 * .reclaimprotocol.org, which Builder reads, so one visitor stays one visitor through to sign-up.
 */
export function startAnalytics() {
  if (started || window.location.hostname !== analyticsConfig.host) return;
  started = true;
  // Both tools record the page URL, so clean it before either loads.
  removePrivateQuery();
  startGoogleAnalytics();
  const posthog = startPostHog();
  window.reclaimAnalytics = {
    track(event, properties) {
      window.gtag?.('event', event, properties);
      void posthog.then(client => client?.capture(event, properties));
    },
  };
}

/**
 * Turns Google Analytics off on /try. Its enhanced measurement records link URLs and form
 * interactions by itself, and /try shows claims and links to account pages. PostHog stays on: it
 * records only page views and the events above.
 */
export function setAnalyticsPath(path: string) {
  const isTry = path === '/try' || path.startsWith('/try/');
  Object.assign(window, { [`ga-disable-${analyticsConfig.gaMeasurementId}`]: isTry });
}

/** Leaves only campaign tokens and click IDs in the address: anything else could be personal. */
function removePrivateQuery() {
  const url = new URL(window.location.href);
  const query = new URLSearchParams(readCampaign(url.search));
  for (const key of [...clickIds, 'vertical']) {
    const value = url.searchParams.get(key);
    if (value && /^[\w.~*-]{1,500}$/.test(value)) query.set(key, value);
  }
  if (query.toString() === url.searchParams.toString()) return;
  url.search = query.toString();
  window.history.replaceState(window.history.state, '', url);
}

function startGoogleAnalytics() {
  const dataLayer: unknown[] = (window.dataLayer ??= []);
  // gtag.js only reads `arguments` objects from the queue, not arrays.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', analyticsConfig.gaMeasurementId);
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${analyticsConfig.gaMeasurementId}`;
  document.head.append(script);
}

async function startPostHog(): Promise<PostHog | undefined> {
  try {
    const { posthog } = await import('posthog-js');
    posthog.init(analyticsConfig.posthogToken, {
      api_host: analyticsConfig.posthogApiHost,
      ui_host: analyticsConfig.posthogUiHost,
      defaults: '2026-08-30',
      person_profiles: 'identified_only',
      capture_pageview: 'history_change',
      capture_pageleave: true,
      respect_dnt: true,
      // Page views and the `track()` events only. Everything below could pick up what a visitor types
      // or the claims that /try shows.
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
    });
    // Builder's name for people who aren't signed in.
    posthog.register({ audience: 'visitor' });
    return posthog;
  } catch {
    // A blocked or missing chunk must never break the page.
    return undefined;
  }
}


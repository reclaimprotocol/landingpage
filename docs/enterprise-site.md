# Enterprise website implementation

## Preview and checks

```sh
npm run dev
npm run build
npm run lint
npx tsc --noEmit
npx playwright install chromium
npm run test:e2e
```

To use an existing Chromium installation instead of downloading one:

```sh
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e
```

The browser suite covers desktop and mobile layouts, WCAG A/AA automated checks, keyboard interactions, images, metadata, attribution, booking and demo handoffs, JavaScript-disabled content, and legacy routes. Screenshots are written to the ignored `test-results/` directory. Third-party navigation is intercepted in automated tests; the tests never submit a booking or connect a real account.

Validated against the local production build: all 32 desktop and mobile browser checks passed; build, TypeScript, and lint passed (11 existing warnings). Checks cover the five-card solution order, gap-section placement, new landing pages, verified-result view, government video, and attribution. The requested text removals and government reuse wording were also confirmed in the generated production HTML. The build still reports the existing AVIF files named `icon.png` and `apple-icon.png` as unoptimized assets.

## Content and extension

- Homepage: `app/page.tsx`.
- The homepage hero uses `app/components/verification-showcase.tsx`: a six-step, user-controlled walkthrough of an employment check. Original supplied screenshots live in `public/showcase/employment/`; each step has a caption, direct selection, Previous/Next controls, and replay. Screenshot navigation does not emit live-verification events. Research and promotions retain their illustrative demos.
- Vertical content: `config/verticals.ts`; shared rendering: `app/components/vertical-page.tsx`.
- New verticals need an explicit route, distinct metadata, three examples, workflow, boundaries, CTA, and FAQ. Do not add placeholder routes.
- The main solution cards are Govt Services, Hiring BGV, Recruiters, Status match, Student Discounts, and Other workflows, in that order. Recruiters links to `/recruiters` for candidate prescreening, with sign-up CTAs linking to the configured form. Government and hiring use the shared vertical template with purpose-specific illustrations; Student Discounts uses a minimal announcement page. Research and promotions remain accessible from the footer.
- New routes: `/solutions/government`, `/solutions/hiring`, and `/solutions/student-discounts`. The government video (`3CDvfm9DYjw`) is configured in `config/verticals.ts` and appears below the workflow section using a lazy-loaded YouTube privacy-enhanced embed.
- The homepage gap section (`app/components/verification-gaps.tsx`) follows `#how` and shows existing checks → Reclaim for missing evidence → the existing decision workflow.
- `evidence` accepts approved, vertical-specific customer quotes and source links. No approved research or purchase-verification case study was available, so no testimonial section is published. Existing customer assets remain available in `public/customers/` and `config/logos.ts`.
- Pricing in `app/components/pricing.tsx` mirrors the Builder plans (Hacker, Growth, Enterprise); update both together.
- The existing routes and `/identity` redirect remain. Homepage anchors `verify`, `pricing`, `results`, `trust`, `integrate`, and `pilot` remain available.
- Enterprise styling is scoped under `.enterprise-site` in `app/enterprise.css` and uses the existing brand colors, logo, typography, source logos, and compliance artwork.
- Social previews: `npm run social:generate`. The generator uses the existing logo and native SVG layout, rendered to PNG with the existing Sharp dependency.

## Measurement

`app/lib/analytics.ts` loads Google Analytics and PostHog, with the same Google Analytics property and PostHog project as Builder. Both keep their visitor ID in a cookie on `.reclaimprotocol.org`, so one visitor can be followed from this site to sign-up in Builder. The public IDs are in `analyticsConfig` (`config/site.ts`). They load only on `reclaimprotocol.org`, so local and preview builds send nothing.

- Before either tool loads, query parameters other than the campaign tokens below, `vertical`, and ad click IDs (such as `gclid` and `fbclid`) are removed from the address, because both tools record it.
- Google Analytics is off on `/try`: it records link URLs and form interactions by itself, and `/try` shows claims and links to account pages.
- PostHog records page views, page leaves and the events below. Autocapture, heatmaps and session replay are off. It honors Do Not Track.

`track()` sends events to `window.reclaimAnalytics`, which `analytics.ts` installs, otherwise to an existing `window.dataLayer`. It also dispatches the browser event `reclaim:analytics` for inspection.

| Event | Trigger |
| --- | --- |
| `cta_click` | A tracked CTA or vertical-selection link is clicked |
| `demo_handoff` | Navigation to the live demo at `/try` |
| `booking_handoff` | A contact CTA is clicked (opens an email to support, cc Harsha) |
| `illustration_started` | Leaving the request stage of the local sample |
| `illustration_completed` | Opening the local illustrative result |

Properties are restricted to `page`, `vertical`, `placement`, and validated `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_id`. Campaign values must be non-personal tokens, 1–100 characters, containing only letters, digits, underscores, dots, and hyphens. The events never carry `utm_term`, arbitrary URL parameters, referrer URLs, claims, account details, proof IDs, or verification results. Session storage preserves campaign tokens during navigation. Unavailable storage or a failed collector never prevents navigation.

Government, hiring, and student-discount landing pages record their own page identity and carry their vertical context through booking links. Browser accessibility checks audit the page, excluding the third-party YouTube player; the embed’s title and destination are checked separately.

Promotions links always carry `vertical=promotions`. Contact links open the founder's Calendly, `https://calendly.com/harsha-reclaimprotocol/30min` (`siteConfig.bookingUrl`), and carry the campaign and `vertical`; `utm_content` gains the vertical so Calendly's booking record keeps it. This context exists in server-rendered links even without JavaScript; incoming campaign preservation requires JavaScript. Booking clicks are not counted as confirmed bookings.

The external demo has no documented cross-origin lifecycle callback to this site. Its API requires private task credentials for status polling. Therefore, this landing page only measures the handoff, not live demo starts or completions. No private demo credentials are created, forwarded, or recorded. Instrument actual starts/completions in the demo application before reporting those conversion metrics. No contact form is added; conversion uses the requested demo and booking destinations.

## Capability and copy checks (13 October 2026)

| Topic | Evidence and decision |
| --- | --- |
| Code sample | A `curl` call to Builder's `POST /verifications/ai-sessions` with the org secret (`RECLAIM_ORG_SECRET`), following the Reclaim MCP's AI-sessions guide. The GitHub username prompt and `githubUsername` data point are an example. The endpoint returned 401 without credentials, so it exists; no authenticated session was created. |
| Result terminology | `isVerified`, `extractedParameters`, `onError`, and the cancel callback are documented. An empty success callback may mean delivery to the configured backend, not missing information. See [message anatomy](https://docs.reclaimprotocol.org/troubleshooting/anatomy). Display records are labeled illustrative application views, not exact API payloads. |
| Live demo | `/try` runs the verification-letter flow (formerly the separate letters app) on Builder's AI sessions API: `POST /verifications/ai-sessions`, status from `GET /verifications/sessions/{id}`, and the Builder-signed result from `GET /verifications/sessions/{id}/result`. The PDF letter embeds that signed result; `/try/verify` checks an uploaded letter. See [Live demo](#live-demo-try). |
| Received email | No established received-email integration was found in this checkout or the previously inspected letters contracts. Copy labels it in development and conditional on support. |
| Website coverage | Shopify and retailer records are illustrative candidate workflows. No universal-coverage claim or new supported-source directory is published. Confirm each pilot's required source and fields. |
| Trust | The [Trust Center](https://trust.reclaimprotocol.org/section/compliance) lists SOC 2 Type II, ISO 27001, and GDPR readiness. [Y Combinator](https://www.ycombinator.com/companies/reclaim-protocol) lists Reclaim. “NIST 500” was not substantiated and is not published; clarify the intended standard and supporting evidence. |
| Customer evidence | Existing logos are not treated as endorsements of these new verticals. Add approved vertical-specific references through `evidence`. |
| Booking | Replaced the Calendly link with an email to support, cc Harsha (December 2026), then back to Harsha's Calendly, since `mailto:` links do nothing for visitors without a mail client (December 2026). |
| Status match | The requested domain returned HTTP 200 after redirecting to its admin login. |
| Hiring BGV | `https://smartverify.in` timed out during validation and was inaccessible through a second fetch mechanism. The user-specified destination is preserved; confirm its availability. |

## Remaining decisions

1. What received-email sources and fields, if any, are approved for production claims?
2. What exact NIST standard and evidence were intended by “NIST 500”?
3. Which customer references are approved for these specific verticals?
4. Is the requested Hiring BGV destination available?

Nothing has been deployed to production.

## Live demo (`/try`)

`/try` is the five-step verification-letter flow (goal, sign-in page, details, agent instructions, review). It calls Builder only from the server; the org secret never reaches the browser.

| Route | Purpose |
| --- | --- |
| `POST /api/try/verifications` | Validates the answers and creates a Builder AI session. Returns the iframe `verificationUrl`, the session ID, and a token bound to that session. |
| `GET /api/try/verifications/{id}` | Polled every 2 seconds. Pending, failed (with Builder's outcome note), or completed with the verified values and proofs. |
| `DELETE /api/try/verifications/{id}` | Cancel. Ends the Builder session (`POST /v/{id}/dispose`). |
| `GET /api/try/verifications/{id}/report` | Renders the PDF letter on demand. It embeds the Builder-signed result as `reclaim-signed-result.json`. |
| `POST /api/try/verify-pdf` | Raw PDF upload (4 MB max) for `/try/verify`. Verifies the embedded signed result; the PDF isn't stored. |

All but `verify-pdf` require `Authorization: Bearer <token>`, an HMAC of the session ID.

**Results without a database.** Builder clears a signed result once a webhook delivers it, and this site has no store. The routes therefore use the org's single **pull** callback subscription: Builder keeps each result until it's acknowledged, which this site never does, or for 7 days. Reading it (`GET /verifications/sessions/{id}/result`) doesn't clear it, so the status and report routes read the same result. The pull subscription is a 90-second lease, so it's renewed before each new session and while a browser polls. A session that ends while nobody is polling can miss its result. Don't use the same org for `proxy_callback_events` or another pull listener.

**Verification.** Results are checked with `@reclaimprotocol/client` (`results.receive`) against Builder's JWKS, the session binding, and every proof. Only values from verified proofs are shown or printed.

**Environment.** Server only:

| Variable | Purpose |
| --- | --- |
| `RECLAIM_ORG_SECRET` | Required. Builder org API key (`rorg_…`) for the org that runs demo sessions. |
| `TRY_TOKEN_SECRET` | Optional. Key for the browser tokens. Defaults to a value derived from the org secret. |
| `TRY_TURNSTILE_SITE_KEY`, `TRY_TURNSTILE_SECRET_KEY` | Optional. Cloudflare Turnstile keys. With both set, starting a session needs a passed check. The widget must allow this site's hostnames. Read at build time, so redeploy after a change. |
| `TRY_SESSION_LIMIT` | Optional. Sessions the whole deployment may start per 10 minutes. Default 30. |
| `RECLAIM_ORG_ETH_PRIVATE_KEY` | Only if the org turns on result encryption. |
| `RECLAIM_BUILDER_URL` | Optional. Defaults to `https://build.reclaimprotocol.org`. |
| `TRY_PUBLIC_URL` | Optional. Origin printed in PDF links. Defaults to `https://reclaimprotocol.org` (or localhost in development). |

**Sign-in page.** Only `https://` on a public domain name passes, in the form and the API. Before creating a session, the API resolves the name and refuses it unless every address is public, so names like `localtest.me` (→ 127.0.0.1) are refused. Protection against DNS rebinding belongs to the component that fetches the page, Reclaim's verification browser.

**Limits.** With the Turnstile keys set, the API first checks the visitor's token and refuses scripts. If Cloudflare can't answer, the request goes on and the limits below still hold.

Each session uses the org's Builder quota. Before each new session, the route asks Builder how many sessions the org started in the last 10 minutes (`GET /orgs/{orgId}/verification-funnel`, live and allowed for the org key). At `TRY_SESSION_LIMIT` (default 30) it refuses, across every server instance. This counts all of the org's sessions, so the demo needs its own org. The check can't be atomic, so each new session counts again up to and including itself, and cancels itself if it's past the limit. Builder doesn't charge sessions that end before sign-in, so only the first `TRY_SESSION_LIMIT` in a window can be used. If Builder can't answer, no session starts, or the new one is cancelled. Each server instance also allows 5 per visitor every 10 minutes. The visitor is identified by `cloudfront-viewer-address`, which a CloudFront function sets from the real connection (IPv6 grouped by /64). `X-Forwarded-For` isn't used, because its leading entries come from the visitor. Builder's plan quota caps the org overall.

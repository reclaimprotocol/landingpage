export const siteConfig = {
  // The live demo behind every "Try a verification" CTA: /try, backed by Builder's AI sessions API.
  demoUrl: '/try',
  // Builder is where developers start: API keys, providers, integration, MCP.
  builderUrl: 'https://build.reclaimprotocol.org',
  // Installs the Reclaim MCP server in a coding agent; every agent-instructions link uses it.
  agentInstallUrl: 'https://build.reclaimprotocol.org/docs/agent-installation.md',
  trustUrl: 'https://trust.reclaimprotocol.org',
  // The founder's Calendly; every "talk to us" CTA uses it.
  bookingUrl: 'https://calendly.com/harsha-reclaimprotocol/30min',
  recruitersSignupUrl: 'https://forms.gle/EjBZpPz5v6fKBFKU6',
  docsUrl: 'https://docs.reclaimprotocol.org',
  blogUrl: 'https://blog.reclaimprotocol.org',
  apiKeysUrl: 'https://build.reclaimprotocol.org',
  whitepaperUrl: 'https://drive.google.com/file/d/1Tok4J6mv7PwRCbwxVNhv4alS82sQJI4E/view',
  githubUrl: 'https://github.com/reclaimprotocol',
  careersUrl: 'https://www.ycombinator.com/companies/reclaim-protocol/jobs',
  privacyPolicyUrl: 'https://reclaimprotocol.notion.site/Privacy-Policy-Reclaim-Protocol-115275b816cb80ab94b8ca8616673658?pvs=4',
  termsUrl: 'https://reclaimprotocol.notion.site/Terms-of-Service-Reclaim-Protocol-13c275b816cb80b1a5ade76c6f2532dd',
};

// The same Google Analytics property and PostHog project as Builder, so a visit can be followed from
// this site to sign-up. Both IDs are public: Builder sends them to every browser.
export const analyticsConfig = {
  host: 'reclaimprotocol.org',
  gaMeasurementId: 'G-3WSEC2XM9J',
  posthogToken: 'phc_qMCTNqXJ3do7ULxnNCNFunKALF8KfupeZisLtSo4Tnxe',
  posthogApiHost: 'https://us.i.posthog.com',
  posthogUiHost: 'https://us.posthog.com',
};

export const solutionLinks = [
  { label: 'Govt Services', href: '/solutions/government', vertical: 'government' },
  { label: 'Hiring BGV', href: '/solutions/hiring', vertical: 'hiring' },
  { label: 'Status match', href: '/status-match', vertical: 'status-match' },
  { label: 'Student Discounts', href: '/solutions/student-discounts', vertical: 'student-discounts' },
  { label: 'Other workflows', href: siteConfig.bookingUrl, vertical: 'other' },
] as const;

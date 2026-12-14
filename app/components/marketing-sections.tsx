import Image from 'next/image';
import { siteConfig } from '@/config/site';
import type { Vertical } from '../lib/measurement';
import Icon from './icons';
import TrackedLink from './tracked-link';
import { YCBadge } from './site-shell';

// Verbatim API calls from the current NodeJS usage guide, checked 2026-10-13.
// This is a server-side excerpt. The full guide covers callbacks and proof verification.
const sdkExample = `curl -sS -X POST https://build.reclaimprotocol.org/verifications/ai-sessions \\
  -H "Authorization: Bearer $RECLAIM_ORG_SECRET" \\
  -H 'Content-Type: application/json' \\
  -d @- <<'JSON' | jq
{
  "prompt": "Verify user's username from GitHub's profile page.",
  "dataPoints": [
    {
      "name": "githubUsername",
      "description": "The username shown on the user's GitHub profile page"
    }
  ],
  "isEmailVerificationAllowed": false
}
JSON`;

export function Integration({ vertical = 'general' }: { vertical?: Vertical }) {
  return <section className="section-pad" id="integrate"><div className="wrap integration-grid">
    <div><p className="eyebrow"><span className="dot" /> FITS YOUR EXISTING WORKFLOW</p><h2>A verification step.<br /><span className="blue-text">Inside your product.</span></h2><p className="lead">Add Reclaim at the point you need more evidence: a difficult eligibility criterion, a receipt exception, or an agent waiting on a user-authorized check.</p>
      <ul className="integration-points"><li><Icon name="check" size={18} /> Choose a source and the information to retrieve.</li><li><Icon name="check" size={18} /> Let your user authorize the connection.</li><li><Icon name="check" size={18} /> Verify returned proofs on your backend and apply your rules.</li></ul>
      <div className="hero-actions"><TrackedLink href={siteConfig.builderUrl} vertical={vertical} placement="workflow" className="btn btn-primary">Start building <Icon name="arrow" size={17} /></TrackedLink></div>
    </div>
    <div className="sdk-card"><div className="sdk-header"><span className="mono">CREATE A VERIFICATION REQUEST</span><span>curl · server</span></div><pre tabIndex={0} aria-label="curl example: start an AI verification session"><code>{sdkExample}</code></pre><div className="sdk-footer"><p>Describe the claim and the data points to return. Here, <code>githubUsername</code> comes from the user’s GitHub profile page. Run it on your server with your org secret, then send the returned <code>verificationUrl</code> to your user.</p><a href={siteConfig.builderUrl}>Get your org secret in Builder ↗</a></div></div>
    <div className="agent-strip"><span className="agent-icon"><Icon name="code" size={25} /></span><div><h3>Building for AI agents?</h3><p>Use Reclaim when a workflow needs source evidence with a user’s authorization. Connect your agent to Builder over MCP to import providers and set up the integration.</p></div><a href={siteConfig.agentInstallUrl} className="text-link">Agent instructions <Icon name="arrow" size={17} /></a></div>
  </div></section>;
}

export function Trust() {
  return <section className="section-pad trust-section" id="trust"><div className="wrap">
    <div className="section-head"><div><p className="eyebrow"><span className="dot" /> BUILT FOR YOUR REVIEW PROCESS</p><h2>Evidence you can examine.<br />A team you can evaluate.</h2></div><YCBadge /></div>
    <div className="trust-layout"><div><p className="lead">AI retrieves the requested information. Cryptographic verification helps your application check the returned evidence.</p><a href={siteConfig.trustUrl} className="text-link">Explore the Trust Center <Icon name="arrow" size={18} /></a></div>
      <div className="compliance-cards">{[{ image: '/soc2.png', label: 'SOC 2 Type II', sub: 'Independent audit' }, { image: '/iso.gif', label: 'ISO 27001', sub: 'Information security' }, { image: '/gdpr.png', label: 'GDPR', sub: 'Readiness' }].map(item => <a key={item.label} href={`${siteConfig.trustUrl}/section/compliance`} className="compliance-card"><Image src={item.image} alt="" width={52} height={52} unoptimized /><strong>{item.label}</strong><span>{item.sub}</span></a>)}</div>
    </div>
  </div></section>;
}

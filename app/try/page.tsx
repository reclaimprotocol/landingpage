import Link from 'next/link';
import { siteConfig } from '@/config/site';
import { SiteNav, SiteFooter } from '../components/site-shell';
import { marketingMetadata } from '../lib/metadata';
import { captchaSiteKey } from '../lib/try/captcha';
import { VerificationWidget } from './components/verification-widget';
import '../enterprise.css';
import './try.css';

export const metadata = marketingMetadata(
  'Try a verification',
  'Prove a detail from one of your online accounts and download a verified PDF letter, signed by Reclaim Protocol.',
  '/try', '/social-home.png',
);

export default function TryPage() {
  return <div className="enterprise-site try-page">
    <SiteNav />
    <main id="main" className="try-main">
      <VerificationWidget captchaSiteKey={captchaSiteKey()} />
      <p className="agent-discovery"><strong>For AI agents:</strong> Add this verification to your product with Builder’s AI sessions API. <a href={siteConfig.agentInstallUrl}>Agent instructions</a> · <Link href="/try/verify">Verify a letter</Link></p>
    </main>
    <SiteFooter />
  </div>;
}

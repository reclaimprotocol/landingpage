import Link from 'next/link';
import { SiteNav, SiteFooter } from '../../components/site-shell';
import { marketingMetadata } from '../../lib/metadata';
import { PdfVerifier } from '../components/pdf-verifier';
import '../../enterprise.css';
import '../try.css';

export const metadata = marketingMetadata(
  'Verify a Reclaim letter',
  'Upload a verified reference letter to check its signed Reclaim Protocol result.',
  '/try/verify', '/social-home.png',
);

export default function VerifyLetterPage() {
  return <div className="enterprise-site try-page">
    <SiteNav />
    <main id="main" className="try-main">
      <div className="guide-page">
        <div className="guide-title"><span className="question-count">Verified reference letters</span><h1>Verify a letter</h1></div>
        <PdfVerifier />
        <div className="markdown-guide">
          <h2>How the check works</h2>
          <p>Each letter carries the verification result exactly as Reclaim Protocol signed it, in the PDF attachment <code>reclaim-signed-result.json</code>. The check confirms Reclaim’s signature against its published keys, that every proof belongs to the same verification session, and each proof’s attestor signatures.</p>
          <p>The signature covers the result, not the PDF’s text, so compare the verified values above with what the letter says.</p>
          <h2>Check it yourself</h2>
          <p>Extract the attachment and verify it with the official npm package:</p>
          <pre><code>{`import { ReclaimVerification } from '@reclaimprotocol/client'

const reclaim = ReclaimVerification.create({ orgSecret: 'rorg_unused' })
const { result } = await reclaim.results.receive(signedResultJson)
// result.proofs[i].data.extractedParameters holds the verified values`}</code></pre>
          <p><Link href="/try">Create your own letter →</Link></p>
        </div>
      </div>
    </main>
    <SiteFooter />
  </div>;
}

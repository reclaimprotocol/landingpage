import { jsonError, TryError, verifySignedResult } from '@/app/lib/try/builder';
import { PdfTooComplexError, readEmbeddedResult } from '@/app/lib/try/report-pdf';

export const dynamic = 'force-dynamic';
// Vercel caps request bodies at 4.5 MB; letters are a few hundred KB.
const MAX_BYTES = 4 * 1024 * 1024;

/** Checks an uploaded letter: reads the embedded Builder-signed result and verifies it.
 *  The PDF is processed in memory and never stored. */
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) throw new TryError(413, 'Upload a PDF of 4 MB or less.');
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > MAX_BYTES) throw new TryError(413, 'Upload a PDF of 4 MB or less.');
    if (!bytes.byteLength || new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new TryError(400, 'Upload the original PDF letter.');
    const signedResult = await readEmbeddedResult(bytes).catch(error => {
      if (error instanceof PdfTooComplexError) throw new TryError(422, 'This PDF isn’t a Reclaim letter. Upload the original letter you received.');
      throw error;
    });
    if (!signedResult) throw new TryError(422, 'This PDF has no Reclaim verification result attached. Upload the original letter you received.');
    const result = await verifySignedResult(signedResult);
    return Response.json({ sessionId: result.sessionId, issuer: result.issuer, keyId: result.keyId, fields: result.fields }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}

import { aiSessionRequest, authorize, fetchVerifiedResult, jsonError, requestedFields, TryError } from '@/app/lib/try/builder';
import { renderReportPdf } from '@/app/lib/try/report-pdf';
import { siteOrigin } from '@/app/lib/try/origin';

export const dynamic = 'force-dynamic';

/** The PDF reference letter for a verified session, rendered on demand from the
 *  Builder-signed result, which the PDF embeds. Nothing is stored on this site. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    authorize(id, request.headers.get('authorization'));
    const [verified, asked] = await Promise.all([fetchVerifiedResult(id), aiSessionRequest(id)]);
    if (!verified) throw new TryError(404, 'This verification has no verified result yet.');
    const result = requestedFields(verified, asked?.dataPoints);
    const pdf = await renderReportPdf(result, { requestedWebsite: asked?.loginUrl ?? null, verifyUrl: `${siteOrigin(request)}/try/verify` });
    return new Response(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="reclaim-reference-letter.pdf"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

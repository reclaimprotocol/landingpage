import { aiSessionRequest, authorize, disposeSession, failureMessage, fetchVerifiedResult, getSession, jsonError, renewResultListener, requestedFields } from '@/app/lib/try/builder';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'no-store' };

/** Status for the widget: pending, completed with verified proofs, or failed. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    authorize(id, request.headers.get('authorization'));
    // Keep the pull subscription live while a visitor waits, so the result is kept.
    await renewResultListener().catch(() => {});
    const session = await getSession(id);
    if (session.status === 'pending') return Response.json({ status: 'pending' }, { headers: noStore });
    if (session.status !== 'success') return Response.json({ status: 'failed', error: failureMessage(session) }, { headers: noStore });
    const [verified, asked] = await Promise.all([fetchVerifiedResult(id), aiSessionRequest(id)]);
    // Builder records the success just before it stores the signed result.
    if (!verified) return Response.json({ status: 'pending' }, { headers: noStore });
    const result = requestedFields(verified, asked?.dataPoints);
    return Response.json({ status: 'completed', fields: result.fields, proofs: result.proofs }, { headers: noStore });
  } catch (error) {
    return jsonError(error);
  }
}

/** Cancels the verification. Idempotent. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    authorize(id, request.headers.get('authorization'));
    await disposeSession(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}

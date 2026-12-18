import { buildAiSessionRequest, parseTryInput } from '@/app/lib/try/input';
import { checkCreateRate, createAiSession, issueToken, jsonError, TryError } from '@/app/lib/try/builder';

export const dynamic = 'force-dynamic';

/** Starts a Builder AI session for the /try widget. Returns the iframe URL and a token
 *  that only this browser holds, for polling, cancelling and the PDF. */
export async function POST(request: Request) {
  try {
    const client = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    let input;
    try {
      input = buildAiSessionRequest(parseTryInput(await request.json()));
    } catch (error) {
      throw new TryError(400, error instanceof Error ? error.message : 'Check your answers and try again.');
    }
    checkCreateRate(client);
    const session = await createAiSession(input);
    return Response.json(
      { verificationId: session.id, token: issueToken(session.id), verificationUrl: session.verificationUrl },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

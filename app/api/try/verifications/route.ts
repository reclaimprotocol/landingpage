import { buildAiSessionRequest, parseTryInput } from '@/app/lib/try/input';
import { checkCreateRate, clientAddress, createAiSession, issueToken, jsonError, TryError } from '@/app/lib/try/builder';
import { assertHuman } from '@/app/lib/try/captcha';
import { checkPublicHost } from '@/app/lib/try/public-host';

export const dynamic = 'force-dynamic';

/** Starts a Builder AI session for the /try widget. Returns the iframe URL and a token
 *  that only this browser holds, for polling, cancelling and the PDF. */
export async function POST(request: Request) {
  try {
    const client = clientAddress(request);
    let input;
    try {
      input = buildAiSessionRequest(parseTryInput(await request.json()));
    } catch (error) {
      throw new TryError(400, error instanceof Error ? error.message : 'Check your answers and try again.');
    }
    await assertHuman(request);
    checkCreateRate(client);
    // The visitor signs in there and Reclaim's verification browser opens it, so it must be
    // a site on the public internet, not a name that points at an internal address.
    if (input.loginUrls?.length) {
      const host = await checkPublicHost(new URL(input.loginUrls[0]).hostname);
      if (host === 'not-found') throw new TryError(400, 'We couldn’t find that website. Check the sign-in page address.');
      if (host === 'not-public') throw new TryError(400, 'That address isn’t a public website. Use the site’s public sign-in page.');
    }
    const session = await createAiSession(input);
    return Response.json(
      { verificationId: session.id, token: issueToken(session.id), verificationUrl: session.verificationUrl },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

/// <reference path="./.sst/platform/config.d.ts" />

// Hosts the site on Lambda behind CloudFront. See docs/lambda-hosting.md.
export default $config({
  app(input) {
    return {
      name: 'reclaim-landing',
      home: 'aws',
      removal: input?.stage === 'production' ? 'retain' : 'remove',
      protect: input?.stage === 'production',
      providers: { aws: { region: 'ap-south-1' } },
    };
  },
  async run() {
    // Only the test site is defined here. Production is added when the domain moves off Amplify.
    if ($app.stage !== 'test') throw new Error(`Unknown stage "${$app.stage}". Use --stage test.`);
    const host = 'landing-test.reclaimprotocol.org';

    const orgSecret = new sst.Secret('RECLAIM_ORG_SECRET');
    const turnstileSiteKey = new sst.Secret('TRY_TURNSTILE_SITE_KEY');
    const turnstileSecretKey = new sst.Secret('TRY_TURNSTILE_SECRET_KEY');

    const usEast1 = new aws.Provider('UsEast1', { region: 'us-east-1' });
    const certificate = aws.acm.getCertificateOutput(
      { domain: '*.reclaimprotocol.org', statuses: ['ISSUED'], mostRecent: true },
      { provider: usEast1 },
    );

    const site = new sst.aws.Nextjs('Site', {
      openNextVersion: '4.3.1',
      domain: {
        name: host,
        dns: sst.aws.dns(),
        // The existing *.reclaimprotocol.org certificate.
        cert: certificate.arn,
      },
      server: { memory: '1024 MB', timeout: '30 seconds' },
      // Used by both the build (/try is prerendered with the site key) and the functions.
      environment: {
        RECLAIM_ORG_SECRET: orgSecret.value,
        TRY_TURNSTILE_SITE_KEY: turnstileSiteKey.value,
        TRY_TURNSTILE_SECRET_KEY: turnstileSecretKey.value,
        TRY_PUBLIC_URL: `https://${host}`,
        // Lambda turns off module detection, which esprima-next (used by @reclaimprotocol/client) needs.
        NODE_OPTIONS: '--experimental-detect-module',
      },
      edge: {
        // The /try rate limit reads this header. Always overwrite it, so a visitor can't fake it.
        viewerRequest: { injection: 'event.request.headers["cloudfront-viewer-address"] = { value: event.viewer.ip + ":0" };' },
        // Keep the test copy out of search results.
        viewerResponse: { injection: 'event.response.headers["x-robots-tag"] = { value: "noindex, nofollow" };' },
      },
    });
    return { url: site.url };
  },
});

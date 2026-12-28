/// <reference path="./.sst/platform/config.d.ts" />

// Hosts the site on Lambda behind CloudFront. See docs/lambda-hosting.md.

// Runs in CloudFront, whose JavaScript lacks newer methods such as flatMap. SST's own `redirects` option drops the query string, which loses campaign parameters.
const redirectWww = `
if (event.request.headers.host.value === "www.reclaimprotocol.org") {
  const params = event.request.querystring;
  const query = Object.keys(params)
    .map(name => (params[name].multiValue || [params[name]]).map(item => item.value ? name + "=" + item.value : name).join("&"))
    .join("&");
  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: { location: { value: "https://reclaimprotocol.org" + event.request.uri + (query ? "?" + query : "") } },
  };
}`;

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
    if ($app.stage !== 'test' && $app.stage !== 'production') throw new Error(`Unknown stage "${$app.stage}". Use test or production.`);
    const production = $app.stage === 'production';
    const host = production ? 'reclaimprotocol.org' : 'landing-test.reclaimprotocol.org';

    const orgSecret = new sst.Secret('RECLAIM_ORG_SECRET');
    const turnstileSiteKey = new sst.Secret('TRY_TURNSTILE_SITE_KEY');
    const turnstileSecretKey = new sst.Secret('TRY_TURNSTILE_SECRET_KEY');

    const usEast1 = new aws.Provider('UsEast1', { region: 'us-east-1' });
    const certificate = aws.acm.getCertificateOutput(
      { domain: production ? host : '*.reclaimprotocol.org', statuses: ['ISSUED'], mostRecent: true },
      { provider: usEast1 },
    );

    const site = new sst.aws.Nextjs('Site', {
      openNextVersion: '4.3.1',
      domain: {
        name: host,
        aliases: production ? [`www.${host}`] : [],
        // The production records existed before SST managed them.
        dns: sst.aws.dns({ override: production }),
        // Issued outside SST. Production's covers the main domain and www.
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
        viewerRequest: {
          injection: [
            ...(production ? [redirectWww] : []),
            'event.request.headers["cloudfront-viewer-address"] = { value: event.viewer.ip + ":0" };',
          ].join('\n'),
        },
        // Keep the test copy out of search results.
        ...(production
          ? {}
          : { viewerResponse: { injection: 'event.response.headers["x-robots-tag"] = { value: "noindex, nofollow" };' } }),
      },
    });
    return { url: site.url };
  },
});

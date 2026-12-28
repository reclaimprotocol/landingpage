# Lambda hosting

`sst.config.ts` runs the site on AWS Lambda behind CloudFront, using SST and the OpenNext adapter.

| Stage | Site |
| --- | --- |
| `production` | https://reclaimprotocol.org, with `www` redirecting to it |
| `test` | https://landing-test.reclaimprotocol.org |

## Deploy

`.github/workflows/deploy-lambda.yml` deploys production on every push to `master`. Start it by hand
to deploy the test site. Its role can update both sites but can't change IAM roles, DNS or CloudFront
settings. To change those, deploy from your own machine with admin access:

```sh
# SST can't read `aws login` sessions directly, so export the session first.
eval "$(aws configure export-credentials --format env)"
npx sst diff --stage production    # preview
npx sst deploy --stage production
```

`sst diff` prints your temporary AWS keys. Don't share its output or run it in GitHub Actions, where
logs are public.

To roll back, revert the commit on `master`.

## Settings

`RECLAIM_ORG_SECRET`, `TRY_TURNSTILE_SITE_KEY` and `TRY_TURNSTILE_SECRET_KEY` are SST secrets, set
separately for each stage. Set one with `npx sst secret set NAME --stage production < file`, then redeploy.

## Things to know

- The site used to run on Amplify, whose CloudFront supplied `cloudfront-viewer-address`. Now a CloudFront
  function sets it, always replacing what the visitor sent. The `/try` per-visitor limit depends on it.
- The same function redirects `www`, because SST's `redirects` option drops the query string.
- Lambda accepts about 4.5 MB of PDF per upload (6 MB after base64). `/api/try/verify-pdf` allows 4 MB.
- Lambda turns off Node's module detection. `NODE_OPTIONS` turns it back on; without it, every `/api/try` route fails.
- Deploy from Linux (the workflow) when you can. `re2` is a compiled package, so a build made on a Mac
  can't load it, and the Reclaim client falls back to standard regular expressions.
- The test site sends `X-Robots-Tag: noindex, nofollow`.
- CloudFront refuses a domain while its DNS still points at another distribution, so change DNS first when moving it.

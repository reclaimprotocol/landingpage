# Lambda hosting

`sst.config.ts` runs the site on AWS Lambda behind CloudFront, using SST and the OpenNext adapter.
Only the `test` stage exists, at https://landing-test.reclaimprotocol.org. Production
(reclaimprotocol.org) is still on Amplify.

## Deploy

SST can't read `aws login` sessions directly, so export the session first:

```sh
eval "$(aws configure export-credentials --format env)"
npx sst diff --stage test    # preview
npx sst deploy --stage test
```

`sst diff` prints your temporary AWS keys. Don't share its output or run it in GitHub Actions, where
logs are public.

`.github/workflows/deploy-lambda.yml` runs the deploy from `master`, started by hand. Its role can
update the site but can't change IAM roles, DNS or CloudFront settings; deploy those changes yourself.

## Settings

`RECLAIM_ORG_SECRET`, `TRY_TURNSTILE_SITE_KEY` and `TRY_TURNSTILE_SECRET_KEY` are SST secrets.
Set one with `npx sst secret set NAME --stage test < file`, then redeploy.

## What differs from Amplify

- Amplify's CloudFront supplies `cloudfront-viewer-address`. Here a CloudFront function sets it,
  always replacing what the visitor sent. The `/try` per-visitor limit depends on it.
- Lambda accepts about 4.5 MB of PDF per upload (6 MB after base64). `/api/try/verify-pdf` allows 4 MB.
- The test site sends `X-Robots-Tag: noindex, nofollow`.
- Lambda turns off Node's module detection. `NODE_OPTIONS` turns it back on; without it, every `/api/try` route fails.
- Deploy from Linux (the workflow) when you can. `re2` is a compiled package, so a build made on a Mac
  can't load it, and the Reclaim client falls back to standard regular expressions.

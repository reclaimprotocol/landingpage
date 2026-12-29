import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const SITE = 'https://reclaimprotocol.org';
const GA_DISABLED = 'ga-disable-G-3WSEC2XM9J';
type PostHogEvent = { event: string; properties: Record<string, unknown> };

// Serves this build as the production host, where analytics is on, and keeps every event local.
async function openAsProduction(page: Page, path: string, baseURL: string) {
  const sent: PostHogEvent[] = [];
  // PostHog drops events from browsers that say they are automated.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
    // Sent while a page closes, when a route can no longer catch it.
    navigator.sendBeacon = () => true;
  });
  await page.route(`${SITE}/**`, async route => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${baseURL}${url.pathname}${url.search}` }) });
  });
  await page.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.route(/posthog\.com/, async route => {
    const body = route.request().postDataBuffer();
    if (body) {
      const json = body[0] === 0x1f ? gunzipSync(body).toString() : body.toString();
      const data = JSON.parse(json);
      sent.push(...(Array.isArray(data) ? data : data.batch ?? [data]));
    }
    await route.fulfill({ json: {} });
  });
  await page.goto(`${SITE}${path}`);
  return sent;
}

const gaCalls = (page: Page) => page.evaluate(() => (window.dataLayer ?? []).map(call => Array.from(call as unknown as ArrayLike<unknown>)));

test('production sends page views and CTA events, without private query data', async ({ page, baseURL }) => {
  const sent = await openAsProduction(page, '/solutions/research?utm_source=threads&utm_campaign=launch&fbclid=abc_123&email=private@example.com&claim=private-claim#faq', baseURL!);
  await expect(page).toHaveURL(`${SITE}/solutions/research?utm_source=threads&utm_campaign=launch&fbclid=abc_123#faq`);
  await expect.poll(() => sent.map(event => event.event)).toContain('$pageview');

  await page.getByRole('link', { name: 'Test one participant criterion' }).first().click();
  await expect(page).toHaveURL(/\/try/);
  await expect.poll(() => sent.map(event => event.event)).toContain('demo_handoff');
  await expect.poll(() => sent.filter(event => event.event === '$pageview').length).toBe(2);

  const calls = await gaCalls(page);
  expect(calls).toContainEqual(['config', 'G-3WSEC2XM9J']);
  expect(calls).toContainEqual(['event', 'cta_click', expect.objectContaining({ vertical: 'research', utm_campaign: 'launch' })]);
  expect(JSON.stringify([sent, calls])).not.toContain('private');
});

test('/try sends page views only, never what a visitor types', async ({ page, baseURL }) => {
  const sent = await openAsProduction(page, '/try', baseURL!);
  await expect.poll(() => sent.map(event => event.event)).toContain('$pageview');
  expect(await page.evaluate(key => Reflect.get(window, key), GA_DISABLED)).toBe(true);
  await page.getByRole('button', { name: 'Create a letter' }).click();
  await page.locator('#proof-goal').fill('private-claim');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('#login-url').fill('https://private.example.com/login');
  await page.getByRole('link', { name: 'Reclaim Protocol home' }).first().click();
  await expect.poll(() => sent.filter(event => event.event === '$pageview').length).toBe(2);
  expect(sent.map(event => event.event).filter(name => !['$pageview', '$pageleave'].includes(name))).toEqual([]);
  expect(await page.evaluate(key => Reflect.get(window, key), GA_DISABLED)).toBe(false);
  expect(JSON.stringify(sent)).not.toContain('private');
});

test('other hosts load no analytics', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(requests.filter(url => /googletagmanager|posthog/.test(url))).toEqual([]);
  expect(await page.evaluate(() => window.reclaimAnalytics)).toBeUndefined();
});

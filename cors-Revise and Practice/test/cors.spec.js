// Folder: test/ contains checks performed in a REAL browser and by a non-browser client.
// Servers use free OS-assigned ports, so these tests do not need npm start.
import { test, expect } from '@playwright/test';
import { createBackend } from '../backend/app.js';
import { createFrontend } from '../frontend/server.js';

const servers = [];
const events = [];
let allowed, denied, api;
async function serve(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1');
    server.once('error', reject);
    server.once('listening', () => {
      servers.push(server);
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

// This function runs INSIDE the page. Therefore browser CORS rules really apply.
async function browserFetch(page, path, options = {}) {
  return page.evaluate(async ({ url, options }) => {
    try {
      const response = await fetch(url, options);
      return { readable: true, status: response.status, type: response.type, requestId: response.headers.get('X-Lab-Request-Id'), text: await response.text() };
    } catch (error) { return { readable: false, error: error.message }; }
  }, { url: api + path, options });
}

test.beforeAll(async () => {
  allowed = await serve(createFrontend());
  denied = await serve(createFrontend());
  api = await serve(createBackend({ allowedOrigins: [allowed], onRequest: event => events.push(event) }));
});
test.afterAll(async () => {
  await Promise.all(servers.map(server => new Promise(resolve => {
    server.closeAllConnections(); server.close(resolve);
  })));
});
test.beforeEach(async ({ page }) => {
  events.length = 0;
  await page.goto(allowed);
});

test('same-origin data needs no CORS permission headers', async ({ page }) => {
  const data = await page.evaluate(async () => (await fetch('/local-data')).json());
  expect(data.message).toContain('Same-origin');
});
test('a cross-origin GET reaches the API but JS cannot read it without CORS', async ({ page }) => {
  expect((await browserFetch(page, '/api/no-cors')).readable).toBe(false);
  expect(events.some(e => e.method === 'GET' && e.path === '/api/no-cors')).toBe(true);
});
test('manual allowlist permits the exact origin and exposes the custom header', async ({ page }) => {
  const result = await browserFetch(page, '/api/manual');
  expect(result.readable).toBe(true); expect(result.status).toBe(200);
  expect(result.requestId).toBeTruthy();
});
test('cors middleware permits the allowed origin', async ({ page }) => {
  expect((await browserFetch(page, '/api/library')).status).toBe(200);
});
test('another port is a different origin and is not on the allowlist', async ({ page }) => {
  await page.goto(denied);
  expect((await browserFetch(page, '/api/manual')).readable).toBe(false);
});
test('public wildcard responses are readable from a disallowed origin without credentials', async ({ page }) => {
  await page.goto(denied);
  expect((await browserFetch(page, '/api/public')).status).toBe(200);
});
test('JSON POST sends OPTIONS before the actual POST', async ({ page }) => {
  const result = await browserFetch(page, '/api/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: 'CORS' }) });
  expect(result.status).toBe(200);
  expect(events.filter(e => e.path === '/api/manual').map(e => e.method)).toEqual(['OPTIONS', 'POST']);
});
test('a header missing from allow-headers prevents the actual request after preflight', async ({ page }) => {
  expect((await browserFetch(page, '/api/manual', { headers: { 'X-Not-Allowed': 'demo' } })).readable).toBe(false);
  expect(events.filter(e => e.path === '/api/manual').map(e => e.method)).toEqual(['OPTIONS']);
});
test('a denied origin fails preflight and does not send its JSON POST', async ({ page }) => {
  await page.goto(denied);
  expect((await browserFetch(page, '/api/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).readable).toBe(false);
  expect(events.filter(e => e.path === '/api/manual').map(e => e.method)).toEqual(['OPTIONS']);
});
test('a simple POST can run even though the browser blocks response access', async ({ page }) => {
  const result = await browserFetch(page, '/api/no-cors', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'topic=CORS' });
  expect(result.readable).toBe(false);
  expect(events.filter(e => e.path === '/api/no-cors').map(e => e.method)).toEqual(['POST']);
});
test('no-cors returns an opaque response, not readable JSON', async ({ page }) => {
  const result = await browserFetch(page, '/api/no-cors', { mode: 'no-cors' });
  expect(result.type).toBe('opaque'); expect(result.status).toBe(0); expect(result.text).toBe('');
});
test('credentials include sends the demo cookie; omit does not', async ({ page }) => {
  expect((await browserFetch(page, '/api/credentials/login', { method: 'POST', credentials: 'include' })).status).toBe(200);
  expect((await browserFetch(page, '/api/credentials/me', { credentials: 'include' })).status).toBe(200);
  // The 401 response is readable because CORS permission and authentication are separate.
  const omitted = await browserFetch(page, '/api/credentials/me', { credentials: 'omit' });
  expect(omitted.readable).toBe(true); expect(omitted.status).toBe(401);
});
test('wildcard origin with credentials include is rejected by the browser', async ({ page }) => {
  expect((await browserFetch(page, '/api/bad-credentials', { credentials: 'include' })).readable).toBe(false);
});
test('a custom response header stays hidden without expose-headers', async ({ page }) => {
  const result = await browserFetch(page, '/api/hidden-header');
  expect(result.readable).toBe(true); expect(result.requestId).toBe(null);
});
test('a non-browser HTTP client can read the no-CORS endpoint', async ({ request }) => {
  const response = await request.get(api + '/api/no-cors', { headers: { Origin: denied } });
  expect(response.status()).toBe(200); expect(response.headers()['access-control-allow-origin']).toBeUndefined();
  expect((await response.json()).message).toContain('Hello');
});
test('manual OPTIONS uses Vary and returns no body', async ({ request }) => {
  const response = await request.fetch(api + '/api/manual', { method: 'OPTIONS', headers: { Origin: allowed, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  expect(response.status()).toBe(204);
  expect(response.headers()['access-control-allow-origin']).toBe(allowed);
  expect(response.headers().vary).toContain('Origin');
  expect(await response.text()).toBe('');
});
test('the learning page can run an example and display the result', async ({ page }) => {
  await page.locator('#api-base').fill(api);
  await page.getByRole('button', { name: '7. JSON POST with preflight', exact: true }).click();
  await expect(page.locator('#output')).toContainText('JSON POST accepted.');
});

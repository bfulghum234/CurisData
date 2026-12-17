import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest as login } from '../functions/login.js';
import { onRequest as gate } from '../functions/_middleware.js';

const origin = 'https://www.curiscorp.com';
const env = {
  DEMO_USERNAME: 'mapping-demo',
  DEMO_PASSWORD: 'test-password',
  GOOGLE_MAPS_API_KEY: 'test-maps-key'
};

function postLogin(password = env.DEMO_PASSWORD, headers = {}, bindings = env) {
  return login({
    request: new Request(origin + '/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ username: env.DEMO_USERNAME, password })
    }),
    env: bindings
  });
}

function visit(path, cookie, bindings = env, method = 'GET') {
  return gate({
    request: new Request(origin + path, { method, headers: cookie ? { Cookie: cookie } : {} }),
    env: bindings,
    next: () => new Response('content', { headers: { 'Cache-Control': 'public, max-age=3600' } })
  });
}

test('direct links to live mapping and reporting pages require login', async () => {
  for (const path of [
    '/demo_report_map', '/demo_report_map.html?refresh=1', '/demo_report_map/',
    '/%64emo_report_map.html', '/specialty_demand_live', '/specialty_demand_preview.html',
    '/urgent_care_live.html', '/specialty_county_report.html'
  ]) {
    const response = await visit(path);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('Location'), '/?login=1');
    assert.match(response.headers.get('Cache-Control'), /no-store/);
  }
  assert.equal((await visit('/demo_report_map', null, env, 'HEAD')).status, 302);
});

test('the public sample and its template remain accessible', async () => {
  for (const path of ['/', '/specialty_demand_sample', '/specialty_demand_report_template?saved-sample=1']) {
    assert.equal((await visit(path)).status, 200, path);
  }
});

test('a valid login grants access to the map, its API calls, and runtime configuration', async () => {
  const response = await postLogin();
  assert.deepEqual(await response.json(), { success: true });
  const setCookie = response.headers.get('Set-Cookie');
  assert.match(setCookie, /^__Host-curis_session=/);
  for (const attribute of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=28800']) {
    assert.ok(setCookie.split('; ').includes(attribute), attribute);
  }
  const cookie = setCookie.split(';')[0];
  const map = await visit('/demo_report_map', cookie);
  assert.equal(await map.text(), 'content');
  assert.equal(map.headers.get('Cache-Control'), 'private, no-store');
  for (const path of ['/data/zipTexas.json', '/reports/meps-v2.9.1/manifest.json', '/api/places-aggregate', '/reports/meps-county-v3.1.0/TX.json', '/api/county-boundaries?state=48']) {
    assert.equal((await visit(path)).status, 401, path);
    assert.equal((await visit(path, cookie)).status, 200, path);
  }

  const runtimeConfig = await login({
    request: new Request(origin + '/login', { headers: { Cookie: cookie } }), env
  });
  assert.equal((await runtimeConfig.json()).googleMapsApiKey, env.GOOGLE_MAPS_API_KEY);
});

test('bad credentials, expired or tampered cookies, and rotated credentials cannot grant access', async () => {
  assert.equal((await postLogin('wrong')).status, 401);
  assert.equal((await postLogin(env.DEMO_PASSWORD, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await postLogin(env.DEMO_PASSWORD, {}, {})).status, 503);
  const noSession = await login({ request: new Request(origin + '/login'), env });
  assert.equal(noSession.status, 401);
  assert.equal((await noSession.json()).googleMapsApiKey, undefined);

  const response = await postLogin();
  const cookie = response.headers.get('Set-Cookie').split(';')[0];
  const tampered = cookie.slice(0, -1) + (cookie.endsWith('0') ? '1' : '0');
  for (const invalid of [tampered, cookie.replace(/=\d+\./, '=1.'), 'curis_session=fake']) {
    assert.equal((await visit('/demo_report_map', invalid)).status, 302);
  }
  assert.equal((await visit('/demo_report_map', cookie, { ...env, DEMO_PASSWORD: 'rotated' })).status, 302);
});

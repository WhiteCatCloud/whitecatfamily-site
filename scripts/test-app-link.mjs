// Tests for GET /app, the one link that sends every visitor to the right app.
// Run: npm run test:app-link
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import { appLinkTarget, US_APP_LIVE } from '../functions/_app-link.js';
import * as app from '../functions/app.js';

const { onRequestGet, onRequestHead } = app;

const EU_APP = 'https://apps.apple.com/app/id6754770126';
const US_APP = 'https://apps.apple.com/app/id6834835936';
const PLAY = 'https://play.google.com/store/apps/details?id=com.whitecatcloud.app';
const US_HOME = '/';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// The link-preview robots that build the card under a shared link.
const PREVIEW_ROBOTS = {
  LinkedIn: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  X: 'Twitterbot/1.0',
  Slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  WhatsApp: 'WhatsApp/2.23.20.0 A',
  Telegram: 'TelegramBot (like TwitterBot)',
  Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  iMessage:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
};

// Real people reading inside an app's own browser. Their user agent names the
// app, but they must reach the store like any other phone.
const IN_APP_BROWSERS = {
  LinkedIn:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.1234',
  Facebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0.47.109;FBDV/iPhone15,2]',
};

const ROUTES = [
  // [what, userAgent, country, usAppLive, want]
  ['iPhone in Slovakia gets the EU app', IPHONE, 'SK', false, EU_APP],
  ['iPhone in Slovakia gets the EU app after the US launch too', IPHONE, 'SK', true, EU_APP],
  ['iPad in Germany gets the EU app', IPAD, 'DE', false, EU_APP],
  ['iPhone in the US gets the US app once it is live', IPHONE, 'US', true, US_APP],
  ['iPhone in Canada gets the US app once it is live', IPHONE, 'CA', true, US_APP],
  ['iPhone in Mexico gets the US app once it is live', IPHONE, 'MX', true, US_APP],
  ['iPhone in the US gets the US homepage before the launch', IPHONE, 'US', false, US_HOME],
  ['iPhone in Canada gets the US homepage before the launch', IPHONE, 'CA', false, US_HOME],
  ['Android in Germany gets Google Play', ANDROID, 'DE', false, PLAY],
  ['Android in the US gets Google Play', ANDROID, 'US', true, PLAY],
  ['a Mac in Germany gets the EU app page, not the website', MAC, 'DE', false, EU_APP],
  ['a Windows PC in France gets the EU app page', WINDOWS, 'FR', true, EU_APP],
  ['a Mac in the US gets the US app page once it is live', MAC, 'US', true, US_APP],
  ['a Mac in the US gets the US homepage before the launch', MAC, 'US', false, US_HOME],
  ['a visitor with no known country gets the EU app', MAC, '', false, EU_APP],
  ['a lower-case country code still counts as the US', IPHONE, 'us', true, US_APP],
  // Norway and Switzerland moved to the US app on 2026-12-10: outside the EU
  // Apple gives no real app IDs, so the EU app is not sold there.
  ['iPhone in Norway gets the US app', IPHONE, 'NO', true, US_APP],
  ['iPad in Switzerland gets the US app', IPAD, 'CH', true, US_APP],
  ['a Mac in Switzerland gets the US app page', MAC, 'CH', true, US_APP],
  ['Android in Norway still gets Google Play', ANDROID, 'NO', true, PLAY],
];

test('the US app is live (on sale since 2026-12-10)', () => {
  assert.equal(US_APP_LIVE, true);
});

for (const [what, userAgent, country, usAppLive, want] of ROUTES) {
  test(what, () => {
    assert.deepEqual(appLinkTarget({ userAgent, country, usAppLive }), { location: want });
  });
}

for (const [name, userAgent] of Object.entries(PREVIEW_ROBOTS)) {
  test(`the ${name} preview robot gets our card, wherever it runs`, () => {
    assert.deepEqual(appLinkTarget({ userAgent, country: 'US', usAppLive: false }), { preview: true });
    assert.deepEqual(appLinkTarget({ userAgent, country: 'DE', usAppLive: true }), { preview: true });
  });
}

for (const [name, userAgent] of Object.entries(IN_APP_BROWSERS)) {
  test(`a person in the ${name} app's browser goes to the store, not to the card`, () => {
    assert.deepEqual(appLinkTarget({ userAgent, country: 'SK', usAppLive: false }), { location: EU_APP });
  });
}

function visit(handler, { userAgent, country, url = 'https://whitecatfamily.com/app', method = 'GET' }) {
  const headers = { 'user-agent': userAgent };
  if (country) headers['cf-ipcountry'] = country;
  return handler({ request: new Request(url, { method, headers }) });
}

test('GET /app redirects a Slovak iPhone to the EU app and is never cached', async () => {
  const res = await visit(onRequestGet, { userAgent: IPHONE, country: 'SK' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), EU_APP);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('vary'), /User-Agent/i);
  assert.match(res.headers.get('vary'), /CF-IPCountry/i);
});

test('GET /app sends a German computer to the App Store, not to the homepage', async () => {
  const res = await visit(onRequestGet, { userAgent: MAC, country: 'DE' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), EU_APP);
});

test('GET /app gives a preview robot a page with our card instead of a redirect', async () => {
  const res = await visit(onRequestGet, { userAgent: PREVIEW_ROBOTS.LinkedIn, country: 'US' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('location'), null);
  assert.match(res.headers.get('content-type'), /^text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const html = await res.text();
  assert.match(html, /<meta property="og:title" content="WhiteCat[^"]+">/);
  assert.match(html, /<meta property="og:description" content="[^"]+">/);
  assert.ok(html.includes('<meta property="og:url" content="https://whitecatfamily.com/app">'));
  assert.ok(
    html.includes('<meta property="og:image" content="https://whitecatfamily.com/assets/img/og-app.png">'),
  );
});

test('the card picture is a file the site really serves', () => {
  assert.ok(existsSync(new URL('../public/assets/img/og-app.png', import.meta.url)));
});

test('the card points at the site it was asked on, so the canary site previews itself', async () => {
  const res = await visit(onRequestGet, {
    userAgent: PREVIEW_ROBOTS.Facebook,
    country: 'US',
    url: 'https://canary.whitecatfamily.com/app',
  });
  const html = await res.text();
  assert.ok(html.includes('content="https://canary.whitecatfamily.com/app"'));
  assert.ok(html.includes('content="https://canary.whitecatfamily.com/assets/img/og-app.png"'));
});

test('HEAD /app answers like GET, so link checkers do not see a dead link', async () => {
  const res = await visit(onRequestHead, { userAgent: IPHONE, country: 'SK', method: 'HEAD' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), EU_APP);
});

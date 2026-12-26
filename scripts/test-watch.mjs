// Tests for /watch, the page behind Watch how in the parent apps: the two help
// videos in the app's language. Run: npm run test:watch
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet } from '../functions/watch.js';
import { WATCH } from '../functions/_watch-texts.js';

const LANGUAGES = ['cs', 'da', 'de', 'en', 'es-ES', 'es-MX', 'fi', 'fr-CA', 'fr-FR', 'it', 'nb', 'nl', 'pl', 'pt', 'sk'];
const page = async (query, accept) => {
  const request = new Request(`https://whitecatfamily.com/watch${query}`, { headers: accept ? { 'accept-language': accept } : {} });
  const res = await onRequestGet({ request });
  return { res, html: await res.text() };
};
const lang = (html) => html.match(/<html lang="([^"]+)"/)[1];

test('all the languages the parent apps speak', () => assert.deepEqual(Object.keys(WATCH).sort(), LANGUAGES));

for (const l of LANGUAGES) {
  test(`${l}: both videos in that language, Apple family first, with their notes`, async () => {
    const { res, html } = await page(`?l=${l}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.equal(lang(html), l);
    const videos = [...html.matchAll(/<video[^>]* src="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(videos.length, 2);
    videos.forEach((src, i) => assert.match(src, new RegExp(`^https://assets\\.whitecatcloud\\.com/help/[^/]+/${l}-${i + 1}\\.mp4$`)));
    assert.equal([...html.matchAll(/<video[^>]* playsinline/g)].length, 2, 'plays on the page, not over it');
    assert.equal([...html.matchAll(/<details/g)].length, 6);
    // The page's own <title> names video 2, so look at the headings.
    assert.deepEqual([...html.matchAll(/<h2><b>\d<\/b><span>([^<]+)</g)].map((m) => m[1]), WATCH[l].videos.map((v) => v.title));
    assert.doesNotMatch(html, /undefined|\{\w+\}/);
  });
}

test('without a language the phone\'s own is used, then English', async () => {
  assert.equal(lang((await page('', 'sk-SK,sk;q=0.9,en;q=0.8')).html), 'sk');
  assert.equal(lang((await page('', 'fr-CA,fr;q=0.9')).html), 'fr-CA');
  assert.equal(lang((await page('', 'fr-BE,fr;q=0.9')).html), 'fr-FR');
  assert.equal(lang((await page('', 'es-419,es;q=0.9')).html), 'es-MX');
  assert.equal(lang((await page('', 'no,nb;q=0.9')).html), 'nb');
  assert.equal(lang((await page('', 'ja')).html), 'en');
  assert.equal(lang((await page('')).html), 'en');
});

test('a made-up language is never written into the page', async () => {
  const { html } = await page('?l=%22%3E%3Cscript%3Ealert(1)%3C/script%3E');
  assert.equal(lang(html), 'en');
  assert.doesNotMatch(html, /alert\(1\)/);
  assert.equal(lang((await page('?l=constructor')).html), 'en');
});

test('no tracking, no cookies, not in search results', async () => {
  const { res, html } = await page('?l=en');
  assert.doesNotMatch(html, /googletagmanager|facebook|gtag|<script/);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
});

test('the site\'s middleware passes it on unchanged, from every country', async () => {
  for (const country of ['SK', 'US', 'DE', 'JP']) {
    const request = new Request('https://whitecatfamily.com/watch?l=sk', { headers: { 'cf-ipcountry': country } });
    const res = await middleware({ request, env: { ASSETS: { fetch: async () => new Response('') } }, next: () => onRequestGet({ request }) });
    assert.equal(res.status, 200, country);
    assert.equal(lang(await res.text()), 'sk');
  }
});

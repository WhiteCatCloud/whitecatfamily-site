// Tests for the two iPhone guides parents find on Google (German and French).
// Run: npm run test:iphone-guides
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { onRequest } from '../functions/_middleware.js';

const SITE = 'https://whitecatfamily.com';
const DE = '/de/kindersicherung-iphone';
const FR = '/fr/controle-parental-iphone';
const GUIDES = [[DE, 'DE', 'de'], [FR, 'FR', 'fr']];
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

async function served(path, country) {
  const res = await onRequest({
    request: new Request(SITE + path, { headers: { 'user-agent': IPHONE, 'cf-ipcountry': country } }),
    env: { ASSETS: { fetch: async (req) => new Response(read('partials/' + req.url.split('/').pop())) } },
    next: async () => new Response(read(`public${path}.html`), { headers: { 'content-type': 'text/html' } }),
  });
  return res.text();
}

for (const [path, country, lang] of GUIDES) {
  test(`${path} is linked with its translation, and with nothing that does not exist`, async () => {
    const html = await served(path, country);
    const links = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, [['de', SITE + DE], ['fr', SITE + FR]]);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}${path}">`));
    assert.match(html, new RegExp(`<html[^>]* lang="${lang}"|<html lang="${lang}"`));
  });

  test(`${path} offers the app in the iPhone banner`, async () => {
    assert.match(await served(path, country), /<meta name="apple-itunes-app" content="app-id=6754770126">/);
  });

  test(`${path} is in the sitemap with its translation`, () => {
    const entry = read('public/sitemap.xml').split('<url>').find((u) => u.includes(`<loc>${SITE}${path}</loc>`));
    assert.ok(entry, 'no entry');
    assert.ok(entry.includes(`hreflang="de" href="${SITE}${DE}"`));
    assert.ok(entry.includes(`hreflang="fr" href="${SITE}${FR}"`));
  });

  test(`${path} is linked from the footer of every page in its language`, () => {
    assert.ok(read(`partials/footer-eu-${lang}.html`).includes(`href="${path}"`));
  });

  test(`${path} only uses pictures and pages of ours that exist`, () => {
    const html = read(`public${path}.html`);
    for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"?#]*)[^"]*"/g)) {
      if (url.endsWith('/')) assert.ok(existsSync(new URL(`../public${url}index.html`, import.meta.url)), url);
      else assert.ok(['', '.html'].some((x) => existsSync(new URL(`../public${url}${x}`, import.meta.url))), url);
    }
  });
}

// Google shows about 60 characters of a title and 155 of a description.
for (const path of ['/de/index', '/fr/index', DE, FR]) {
  test(`${path} has a title and a description that name the iPhone and fit on Google`, () => {
    const html = read(`public${path}.html`);
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    const text = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.match(title, /iPhone/);
    assert.match(title, /Kindersicherung|[Cc]ontrôle parental/);
    assert.ok(title.length <= 62, `title: ${title.length}`);
    assert.ok(text.length <= 160, `description: ${text.length}`);
  });
}

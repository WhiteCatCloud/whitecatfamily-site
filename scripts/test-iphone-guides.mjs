// Tests for the iPhone guides parents find on Google, each in German and French:
// the main guide, and the one for parents who have an Android phone themselves.
// Run: npm run test:iphone-guides
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { onRequest } from '../functions/_middleware.js';

const SITE = 'https://whitecatfamily.com';
const DE = '/de/kindersicherung-iphone';
const FR = '/fr/controle-parental-iphone';
const ANDROID_DE = '/de/kindersicherung-iphone-android';
const ANDROID_FR = '/fr/controle-parental-iphone-android';
const GUIDES = [[DE, FR], [ANDROID_DE, ANDROID_FR]].flatMap(([de, fr]) => [
  { path: de, country: 'DE', lang: 'de', de, fr },
  { path: fr, country: 'FR', lang: 'fr', de, fr },
]);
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

for (const { path, country, lang, de, fr } of GUIDES) {
  test(`${path} is linked with its translation, and with nothing that does not exist`, async () => {
    const html = await served(path, country);
    const links = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, [['de', SITE + de], ['fr', SITE + fr]]);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}${path}">`));
    assert.match(html, new RegExp(`<html[^>]* lang="${lang}"|<html lang="${lang}"`));
  });

  test(`${path} offers the app in the iPhone banner`, async () => {
    assert.match(await served(path, country), /<meta name="apple-itunes-app" content="app-id=6754770126">/);
  });

  test(`${path} is in the sitemap with its translation`, () => {
    const entry = read('public/sitemap.xml').split('<url>').find((u) => u.includes(`<loc>${SITE}${path}</loc>`));
    assert.ok(entry, 'no entry');
    assert.ok(entry.includes(`hreflang="de" href="${SITE}${de}"`));
    assert.ok(entry.includes(`hreflang="fr" href="${SITE}${fr}"`));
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
for (const path of ['/de/index', '/fr/index', ...GUIDES.map((g) => g.path)]) {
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

// Parents with an Android phone: their guide is one tap away from the main one,
// and their store comes first.
for (const [guide, android] of [[DE, ANDROID_DE], [FR, ANDROID_FR]]) {
  test(`${guide} sends parents with an Android phone to ${android}`, () => {
    const main = read(`public${guide}.html`).split('<main')[1];
    assert.ok(main.includes(`href="${android}"`));
  });

  test(`${android} offers Google Play before the App Store, and links back to the main guide`, () => {
    const main = read(`public${android}.html`).split('<main')[1];
    const play = main.indexOf('https://play.google.com/store/apps/details?id=com.whitecatcloud.app');
    const apple = main.indexOf('https://apps.apple.com/');
    assert.ok(play > 0, 'no Google Play button');
    assert.ok(apple < 0 || play < apple, 'the App Store comes first');
    assert.ok(main.includes(`href="${guide}"`));
  });
}

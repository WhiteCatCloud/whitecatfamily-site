// functions/watch.js
// GET /watch?l=<language>: the two help videos for parents, in the language of
// the app that opened it ("Watch how" on Link a device, both parent apps):
// 1. add your child to your Apple family, 2. add WhiteCat Kids.
// A phone page: no menu, no cookies, no tracking, no scripts. The words are in
// _watch-texts.js; the videos sit next to the firmware files, because 30 of them
// would make this repository ten times bigger. A new cut gets a new folder name,
// so nobody is served an old one from a cache.

import { WATCH } from './_watch-texts.js';

const FILES = 'https://assets.whitecatcloud.com/help/2026-12-26';

// The phone's language when the link has none: es-419 and es-US read Mexico's
// Spanish, fr-BE France's French, no Bokmål.
const REGION = { 'es-es': 'es-ES', es: 'es-MX', 'fr-ca': 'fr-CA', fr: 'fr-FR', no: 'nb', nn: 'nb' };
const known = (l) => (Object.hasOwn(WATCH, l) ? l : null);
export function pickWatchLanguage(asked, accept) {
  if (asked && known(asked)) return asked;
  for (const part of (accept || '').toLowerCase().split(',')) {
    const tag = part.split(';')[0].trim();
    const base = tag.split('-')[0];
    const l = REGION[tag] || REGION[base] || known(base);
    if (l) return l;
  }
  return 'en';
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSS = `
:root{color-scheme:light;--ink:#1B2A4A}
*{box-sizing:border-box}
body{margin:0;background:#EEF3FA;color:var(--ink);font:400 17px/1.45 -apple-system,system-ui,Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:480px;margin:0 auto;padding:24px 20px 48px}
header{display:flex;align-items:center;gap:12px;font-weight:700;margin-bottom:8px}
header img{width:40px;height:40px;border-radius:10px}
section{margin-top:28px}
h2{display:flex;gap:12px;font-size:22px;line-height:1.25;margin:0 0 14px}
h2 b{flex:none;width:32px;height:32px;border-radius:16px;background:#F5B700;display:flex;align-items:center;justify-content:center;font-size:17px}
h2 span{padding-top:2px}
video{display:block;width:min(100%,calc(78vh*9/16));height:auto;aspect-ratio:9/16;margin:0 auto;border-radius:24px;background:#DDE6F2}
details{background:#fff;border-radius:16px;margin-top:10px;padding:0 16px}
summary{padding:14px 0;font-weight:600;cursor:pointer}
details p{margin:0;padding:0 0 16px}
`;

function render(l) {
  const videos = WATCH[l].videos.map(({ title, notes }, i) => `
<section>
<h2><b>${i + 1}</b><span>${esc(title)}</span></h2>
<video controls playsinline preload="metadata" width="1080" height="1920" aria-label="${esc(title)}" poster="${FILES}/${l}-${i + 1}.jpg" src="${FILES}/${l}-${i + 1}.mp4"></video>
${notes.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>`).join('\n');
  return `<!DOCTYPE html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>WhiteCat: ${esc(WATCH[l].videos[1].title)}</title>
<link rel="icon" href="/assets/img/favicon.png">
<style>${CSS}</style>
</head>
<body>
<main>
<header><img src="/assets/img/apple-touch-icon.png" alt="">WhiteCat</header>
${videos}
</main>
</body>
</html>`;
}

export function onRequestGet({ request }) {
  const l = pickWatchLanguage(new URL(request.url).searchParams.get('l'), request.headers.get('accept-language'));
  return new Response(render(l), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'private, max-age=0, must-revalidate' },
  });
}

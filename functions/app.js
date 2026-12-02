// functions/app.js
// GET /app — one short URL that lands every visitor on the right app.
//
// Why this exists: every "get the app" needs one link — the homepage QR code,
// the setup guide, a LinkedIn post, an ad. Two store links (or two QR codes)
// make the reader choose between iOS and Android, and between the US and the
// EU parent app, before they can do anything. This route makes those choices
// for them from the device and the country. The rules live in _app-link.js.
//
// Deliberately NOT box-printed. /guide and /doc are the immovable URLs; this
// one is free to change.

import { US_APP_LIVE, appLinkTarget, previewCardHtml } from './_app-link.js';

// Per-visitor answer — never let a CDN or browser cache one visitor's answer
// and serve it to another.
const NEVER_SHARED = { 'cache-control': 'no-store', vary: 'User-Agent, CF-IPCountry' };

export function onRequestGet(context) {
  const { request } = context;
  const target = appLinkTarget({
    userAgent: request.headers.get('user-agent'),
    country: request.headers.get('cf-ipcountry'),
    usAppLive: US_APP_LIVE,
  });

  if (target.preview) {
    return new Response(previewCardHtml(new URL(request.url).origin), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', ...NEVER_SHARED },
    });
  }

  return new Response(null, {
    status: 302,
    headers: { location: target.location, ...NEVER_SHARED },
  });
}

// Link checkers and some chat apps ask with HEAD first. Without this they got
// a 404 and could mark the link as dead.
export function onRequestHead(context) {
  const res = onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}

// functions/kids.js
// GET /kids — short link to WhiteCat Kids, the free app that goes on a
// child's iPhone or iPad (both the US app and the EU router app pair with it).
// Every device goes to the App Store page. It used to send non-iPhone visitors
// to the homepage, so on a computer the "WhiteCat Kids" link looked broken
// (2026-12-01). The App Store web page works on any browser and picks the
// visitor's own storefront.

const KIDS_URL = 'https://apps.apple.com/app/id6829137355';

export function onRequestGet() {
  return new Response(null, {
    status: 302,
    headers: { location: KIDS_URL, 'cache-control': 'no-store' },
  });
}

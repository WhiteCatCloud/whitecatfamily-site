// functions/_app-link.js
// Where GET /app sends a visitor. One visitor, one app: nobody is ever asked
// to choose between the two parent apps.
//
// Two parent apps since 2026-11. WhiteCat Parental Control (no router, Apple
// Screen Time) is for the countries in US_APP_COUNTRIES. Everyone else gets
// the router app, WhiteCat: Parental Controls. Their App Store countries never
// overlap, so a store link for the wrong country is a "page not found".

// WhiteCat Parental Control is on sale since 2026-12-10. Set to false only if
// its store page goes away: those countries then get the US homepage.
export const US_APP_LIVE = true;

// Add a country here on the day its App Store listing moves from the EU app to
// the US app, never earlier. Norway and Switzerland moved on 2026-12-10:
// outside the EU Apple gives no real app IDs, so the EU app is not sold there.
const US_APP_COUNTRIES = new Set(['US', 'CA', 'MX', 'NO', 'CH']);

// The App Store countries of WhiteCat: Parental Controls: the 27 of the EU.
const EU_APP_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
  'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES',
  'SE',
]);

const EU_APP_ID = '6754770126';
const US_APP_ID = '6834835936';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.whitecatcloud.app';
const US_HOME = '/';

// The robots that build the card under a shared link. They sit in one country
// (mostly the US) whatever the reader's country is, so following the redirect
// would put the wrong app, or a "page not found", on every card. They get our
// own card instead. A person reading inside an app's browser has a different
// user agent (LinkedInApp, FBAN) and is routed like any other phone.
const PREVIEW_ROBOT =
  /LinkedInBot|facebookexternalhit|Facebot|Twitterbot|Slackbot|WhatsApp\/|TelegramBot|Discordbot|SkypeUriPreview|Pinterestbot|redditbot|Bluesky|Mastodon|vkShare|Viber|Iframely|Embedly/i;

// The App Store page of one parent app. A phone gets the address without a
// country and opens its own store. A computer needs the country in it: without
// one Apple shows it the US store, where the EU app is a "page not found". In a
// country without the app a computer gets a page that at least exists: Ireland
// (in English) for the EU app, the US for the US app.
export function appStoreUrl(appId, { userAgent, country }) {
  if (/iPhone|iPad|iPod/i.test(userAgent || '')) return `https://apps.apple.com/app/id${appId}`;
  const cc = (country || '').toUpperCase();
  const [soldIn, otherwise] = appId === US_APP_ID ? [US_APP_COUNTRIES, 'US'] : [EU_APP_COUNTRIES, 'IE'];
  return `https://apps.apple.com/${(soldIn.has(cc) ? cc : otherwise).toLowerCase()}/app/id${appId}`;
}

// The same for the App Store buttons in a page: they are written without a
// country. Links that carry one (the /de/ or /sk/ pages) stay as they are.
const PARENT_APP_LINK = new RegExp(`https://apps\\.apple\\.com/app/id(${EU_APP_ID}|${US_APP_ID})(?!\\d)`, 'g');
export function withStoreCountry(html, visitor) {
  return html.replace(PARENT_APP_LINK, (_, appId) => appStoreUrl(appId, visitor));
}

// Safari's own app banner on an iPhone, for the app of the visitor's country.
// On the pages that present the product (home, guide, FAQ, articles); legal
// and order pages stay plain, and a page with its own banner keeps that one.
const BANNER_PAGE = /^\/((en|de|fr|sk|pl)(\/(index|guide|faq|kindersicherung-iphone(-android)?|controle-parental-iphone(-android)?)?)?|index|guide|faq|digital-heroin(\/.*)?)?(\.html)?$/;
export function withAppBanner(html, { pathname, country, usAppLive }) {
  if (!BANNER_PAGE.test(pathname) || html.includes('name="apple-itunes-app"')) return html;
  const inUs = US_APP_COUNTRIES.has((country || '').toUpperCase());
  if (inUs && !usAppLive) return html;
  return html.replace('</head>', `<meta name="apple-itunes-app" content="app-id=${inUs ? US_APP_ID : EU_APP_ID}">\n</head>`);
}

export function appLinkTarget({ userAgent, country, usAppLive }) {
  const ua = userAgent || '';
  if (PREVIEW_ROBOT.test(ua)) return { preview: true };

  // Android has one app in every country.
  if (/Android/i.test(ua)) return { location: PLAY_URL };

  // iPhones, iPads and computers all get the App Store page of their country's
  // app. On a computer that page shows the app and hands it over to the phone,
  // which beats landing on the homepage and looking for a button.
  if (!US_APP_COUNTRIES.has((country || '').toUpperCase())) {
    return { location: appStoreUrl(EU_APP_ID, { userAgent, country }) };
  }
  return { location: usAppLive ? appStoreUrl(US_APP_ID, { userAgent, country }) : US_HOME };
}

// The page a preview robot reads. Addresses use the site it was asked on, so
// the canary site previews itself.
export function previewCardHtml(origin) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>WhiteCat: Parental Controls · Get the app</title>
<meta name="description" content="Screen time rules your kids can't skip. Get the WhiteCat app for your phone.">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="WhiteCat">
<meta property="og:title" content="WhiteCat: Parental Controls · Get the app">
<meta property="og:description" content="Screen time rules your kids can't skip. Get the WhiteCat app for your phone.">
<meta property="og:url" content="${origin}/app">
<meta property="og:image" content="${origin}/assets/img/og-app.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head>
<body>
<p><a href="${origin}/app">Get the WhiteCat app</a></p>
</body>
</html>
`;
}

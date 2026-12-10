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

const EU_APP_URL = 'https://apps.apple.com/app/id6754770126';
const US_APP_URL = 'https://apps.apple.com/app/id6834835936';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.whitecatcloud.app';
const US_HOME = '/';

// The robots that build the card under a shared link. They sit in one country
// (mostly the US) whatever the reader's country is, so following the redirect
// would put the wrong app, or a "page not found", on every card. They get our
// own card instead. A person reading inside an app's browser has a different
// user agent (LinkedInApp, FBAN) and is routed like any other phone.
const PREVIEW_ROBOT =
  /LinkedInBot|facebookexternalhit|Facebot|Twitterbot|Slackbot|WhatsApp\/|TelegramBot|Discordbot|SkypeUriPreview|Pinterestbot|redditbot|Bluesky|Mastodon|vkShare|Viber|Iframely|Embedly/i;

export function appLinkTarget({ userAgent, country, usAppLive }) {
  const ua = userAgent || '';
  if (PREVIEW_ROBOT.test(ua)) return { preview: true };

  // Android has one app in every country.
  if (/Android/i.test(ua)) return { location: PLAY_URL };

  // iPhones, iPads and computers all get the App Store page of their country's
  // app. On a computer that page shows the app and hands it over to the phone,
  // which beats landing on the homepage and looking for a button.
  if (!US_APP_COUNTRIES.has((country || '').toUpperCase())) return { location: EU_APP_URL };
  return { location: usAppLive ? US_APP_URL : US_HOME };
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

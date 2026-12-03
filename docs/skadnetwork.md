# SKAdNetwork install reports (Apple's copies)

The iOS app names `https://whitecatfamily.com` as its
`NSAdvertisingAttributionReportEndpoint`. Apple then POSTs a copy of every
**winning** install-validation postback (an ad install Apple credited to an ad
network, e.g. Meta) to `/.well-known/skadnetwork/report-attribution/`.
`functions/_skadnetwork.js` checks Apple's signature and stores each report in
D1 (`whitecat-site-stats`, table `skan_postback`, see `migrations/0002`).
We use it to check Meta's install numbers against Apple's.

- Reports arrive 24 to 48+ hours after the install (Apple adds a random delay),
  so `received_at` is the day Apple sent it, not the install day.
- Count only `signature_ok = 1`. A 0 is a test or a forged POST.
- Apple retries until it gets a 200; a repeat (same transaction-id and
  postback-sequence-index) is stored once.
- EU app id `6754770126`, US app id `6834835936`. Meta's ad network ids are
  `v9wttpbfk9.skadnetwork` and `n38lu8286q.skadnetwork`.

## Installs per day and campaign (source identifier)

```bash
npx wrangler d1 execute whitecat-site-stats --remote --command "
SELECT substr(received_at, 1, 10) AS day, app_id, ad_network_id, source_identifier,
       count(*) AS installs, sum(redownload) AS redownloads
FROM skan_postback
WHERE signature_ok = 1
GROUP BY day, app_id, ad_network_id, source_identifier
ORDER BY day DESC, installs DESC"
```

## Everything that came in, newest first (tests and failed signatures too)

```bash
npx wrangler d1 execute whitecat-site-stats --remote --command "
SELECT id, received_at, version, ad_network_id, source_identifier, app_id,
       conversion_value, coarse_conversion_value, signature_ok
FROM skan_postback ORDER BY id DESC LIMIT 20"
```

## Test POST

An unsigned test is stored with `signature_ok = 0` and answers `200 ok`:

```bash
curl -s -X POST https://whitecatfamily.com/.well-known/skadnetwork/report-attribution/ \
  -H 'content-type: application/json' \
  -d '{"version":"4.0","ad-network-id":"test.skadnetwork","source-identifier":"1","app-id":6754770126,"transaction-id":"test-1","redownload":false,"fidelity-type":1,"did-win":true,"postback-sequence-index":0}'
```

Delete test rows afterwards:
`DELETE FROM skan_postback WHERE signature_ok = 0 AND ad_network_id = 'test.skadnetwork'`.

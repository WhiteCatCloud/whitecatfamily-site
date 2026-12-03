// functions/_skadnetwork.js
// Receiver for Apple's SKAdNetwork install reports. The iOS app's Info.plist
// names https://whitecatfamily.com as NSAdvertisingAttributionReportEndpoint, so
// Apple POSTs a copy of every WINNING install-validation postback (an ad install
// Apple credited to an ad network, e.g. Meta) to SKAN_PATH. We keep each one
// as received, so Meta's install numbers can be checked against Apple's.
//
// The report is anonymous by Apple's design: ad network, campaign / source
// identifier, app ids, conversion value, redownload flag and Apple's signature.
// No user or device data. We store no IP or header either.
//
// Each report is saved to D1 (table skan_postback, migrations/0002) with
// signature_ok = 1 when Apple's signature verifies, 0 when it does not (a
// test or a forged POST: never count those), NULL for versions 1.0 / 2.0,
// which use a P-192 key that WebCrypto cannot check.
// Daily count recipe: docs/skadnetwork.md.
//
// Apple: developer.apple.com/documentation/storekit/verifying-an-install-validation-postback
// "respond with an HTTP status code 200 OK. If the device doesn't receive the
// 200 status code, it attempts to send the postback up to nine times over a
// maximum of 9 days." So 200 once stored (or already stored), 500 when the
// database fails (Apple retries), 400/413 for bodies Apple would never send.

export const SKAN_PATH = '/.well-known/skadnetwork/report-attribution/';
const MAX_BODY = 16 * 1024;

// Apple's NIST P-256 public key for postback versions 2.1 and later (SPKI, base64).
const APPLE_P256_KEY =
  'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEWdp8GPcGqmhgzEFj9Z2nSpQVddayaPe4FMzqM9wib1+aHaaIzoHoLN9zW4K8y4SPykE3YVK3sVqW6Af0lfx3gg==';
const SEP = '⁣'; // INVISIBLE SEPARATOR, Apple's field separator

export function isSkanPath(pathname) {
  return pathname === SKAN_PATH || pathname === SKAN_PATH.slice(0, -1);
}

function text(v) {
  return typeof v === 'boolean' ? String(v) : String(v ?? '');
}

// The fields Apple signs, in Apple's order, joined by U+2063. null when the
// version is not one we can verify (1.0 has no version field, 2.0 uses P-192).
export function signedString(p) {
  const v = typeof p.version === 'string' ? p.version : '';
  const major = v.split('.')[0];
  const opt = (k) => (p[k] !== undefined && p[k] !== null ? [p[k]] : []);
  let fields;
  if (major === '4') {
    // A web ad carries source-domain instead of source-app-id.
    const source = p['source-app-id'] !== undefined ? opt('source-app-id') : opt('source-domain');
    fields = [v, p['ad-network-id'], p['source-identifier'], p['app-id'], p['transaction-id'],
      p.redownload, ...source, p['fidelity-type'], p['did-win'], p['postback-sequence-index']];
  } else if (v === '3.0') {
    fields = [v, p['ad-network-id'], p['campaign-id'], p['app-id'], p['transaction-id'],
      p.redownload, ...opt('source-app-id'), p['fidelity-type'], p['did-win']];
  } else if (v === '2.2') {
    fields = [v, p['ad-network-id'], p['campaign-id'], p['app-id'], p['transaction-id'],
      p.redownload, ...opt('source-app-id'), p['fidelity-type']];
  } else if (v === '2.1') {
    fields = [v, p['ad-network-id'], p['campaign-id'], p['app-id'], p['transaction-id'],
      p.redownload, ...opt('source-app-id')];
  } else {
    return null;
  }
  return fields.map(text).join(SEP);
}

function b64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Apple's signature is DER (SEQUENCE of INTEGER r, INTEGER s); WebCrypto wants
// r || s, each left-padded to the curve size (32 bytes for P-256).
function derToRaw(der, size = 32) {
  let i = 0;
  const len = () => {
    let n = der[i++];
    if (n & 0x80) {
      let bytes = n & 0x7f;
      n = 0;
      while (bytes--) n = (n << 8) | der[i++];
    }
    return n;
  };
  if (der[i++] !== 0x30) throw new Error('not a DER sequence');
  len();
  const int = () => {
    if (der[i++] !== 0x02) throw new Error('not a DER integer');
    const n = len();
    let v = der.slice(i, i + n);
    i += n;
    while (v.length > size && v[0] === 0) v = v.slice(1);
    if (v.length > size || v.length === 0) throw new Error('bad integer length');
    const out = new Uint8Array(size);
    out.set(v, size - v.length);
    return out;
  };
  const r = int();
  const s = int();
  const raw = new Uint8Array(size * 2);
  raw.set(r, 0);
  raw.set(s, size);
  return raw;
}

let keyPromise;
function appleKey() {
  keyPromise ??= crypto.subtle.importKey(
    'spki', b64(APPLE_P256_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'],
  );
  return keyPromise;
}

// true = Apple signed it, false = it does not verify, null = not checkable.
export async function verifyPostback(p) {
  const data = signedString(p);
  if (data === null) return null;
  const sig = p['attribution-signature'];
  if (typeof sig !== 'string' || sig === '') return false;
  try {
    const raw = derToRaw(b64(sig));
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, await appleKey(), raw, new TextEncoder().encode(data),
    );
  } catch {
    return false;
  }
}

const str = (v) => (v === undefined || v === null ? null : String(v));
const int = (v) => (Number.isInteger(v) ? v : null);
const bool = (v) => (v === true ? 1 : v === false ? 0 : null);

function reply(status, body) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function handleSkadnetwork(context) {
  const { request, env } = context;
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY) return reply(413, 'too large');
  const body = await request.text();
  if (body.length > MAX_BODY) return reply(413, 'too large');

  let p;
  try {
    p = JSON.parse(body);
  } catch {
    return reply(400, 'not json');
  }
  if (!p || typeof p !== 'object' || Array.isArray(p)) return reply(400, 'not a postback');

  const ok = await verifyPostback(p);
  const row = {
    received_at: new Date().toISOString(),
    version: str(p.version),
    ad_network_id: str(p['ad-network-id']),
    // 4.0 renamed campaign-id to source-identifier; one column for both.
    source_identifier: str(p['source-identifier'] ?? p['campaign-id']),
    app_id: str(p['app-id']),
    transaction_id: str(p['transaction-id']),
    // Before 4.0 there is one postback per install: index 0.
    postback_sequence_index: int(p['postback-sequence-index']) ?? 0,
    redownload: bool(p.redownload),
    did_win: bool(p['did-win']),
    fidelity_type: int(p['fidelity-type']),
    conversion_value: int(p['conversion-value']),
    coarse_conversion_value: str(p['coarse-conversion-value']),
    source_app_id: str(p['source-app-id']),
    source_domain: str(p['source-domain']),
    signature_ok: ok === null ? null : ok ? 1 : 0,
    raw: body,
  };

  if (!env.DB) {
    console.error('skadnetwork: no DB binding');
    return reply(500, 'not stored');
  }
  const cols = Object.keys(row);
  try {
    // Apple retries until it sees a 200: the same transaction + index is kept once.
    await env.DB.prepare(
      `INSERT OR IGNORE INTO skan_postback (${cols.join(', ')}) VALUES (${cols.map((_, i) => '?' + (i + 1)).join(', ')})`,
    ).bind(...cols.map((c) => row[c])).run();
  } catch (err) {
    console.error('skadnetwork: store failed:', err.message);
    return reply(500, 'not stored');
  }
  return reply(200, 'ok');
}

// Tests for the SKAdNetwork receiver: Apple's copies of winning install reports,
// POSTed to /.well-known/skadnetwork/report-attribution/.
// Run: npm run test:skadnetwork
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SKAN_PATH,
  isSkanPath,
  signedString,
  verifyPostback,
  handleSkadnetwork,
} from '../functions/_skadnetwork.js';
import { onRequest as middleware } from '../functions/_middleware.js';

// Apple's own examples ("a verified signature… use the parameter values and
// signature in the examples to test your code"), copied verbatim from
// developer.apple.com/documentation/storekit/verifying-an-install-validation-postback
// and the "combining parameters" pages for 3.0 and 2.2.
const V4_HIGH = {
  version: '4.0',
  'ad-network-id': 'com.example',
  'source-identifier': '5239',
  'app-id': 525463029,
  'transaction-id': '6aafb7a5-0170-41b5-bbe4-fe71dedf1e30',
  redownload: false,
  'source-domain': 'example.com',
  'fidelity-type': 1,
  'did-win': true,
  'conversion-value': 63,
  'postback-sequence-index': 0,
  'attribution-signature':
    'MEUCIGRmSMrqedNu6uaHyhVcifs118R5z/AB6cvRaKrRRHWRAiEAv96ne3dKQ5kJpbsfk4eYiePmrZUU6sQmo+7zfP/1Bxo=',
};
const V4_LOW = {
  version: '4.0',
  'ad-network-id': 'com.example',
  'source-identifier': '39',
  'app-id': 525463029,
  'transaction-id': '6aafb7a5-0170-41b5-bbe4-fe71dedf1e31',
  redownload: false,
  'source-domain': 'example.com',
  'fidelity-type': 1,
  'did-win': true,
  'coarse-conversion-value': 'high',
  'postback-sequence-index': 0,
  'attribution-signature':
    'MEUCIQD4rX6eh38qEhuUKHdap345UbmlzA7KEZ1bhWZuYM8MJwIgMnyiiZe6heabDkGwOaKBYrUXQhKtF3P/ERHqkR/XpuA=',
};
const V3_WIN = {
  version: '3.0',
  'ad-network-id': 'example123.skadnetwork',
  'campaign-id': 42,
  'transaction-id': '6aafb7a5-0170-41b5-bbe4-fe71dedf1e28',
  'app-id': 525463029,
  'attribution-signature':
    'MEYCIQD5eq3AUlamORiGovqFiHWI4RZT/PrM3VEiXUrsC+M51wIhAPMANZA9c07raZJ64gVaXhB9+9yZj/X6DcNxONdccQij',
  redownload: true,
  'source-app-id': 1234567891,
  'fidelity-type': 1,
  'conversion-value': 20,
  'did-win': true,
};
const V22 = {
  version: '2.2',
  'ad-network-id': 'com.example',
  'campaign-id': 42,
  'transaction-id': '6aafb7a5-0170-41b5-bbe4-fe71dedf1e28',
  'app-id': 525463029,
  'attribution-signature':
    'MEYCIQDTuQ1Z4Tpy9D3aEKbxLl5J5iKiTumcqZikuY/AOD2U7QIhAJAaiAv89AoquHXJffcieEQXdWHpcV8ZgbKN0EwV9/sY',
  redownload: true,
  'source-app-id': 1234567891,
  'fidelity-type': 1,
  'conversion-value': 20,
};

const SEP = '\u2063';

// A stand-in for the D1 binding: records every statement and its values.
function fakeDb({ fail = false, changes = 1 } = {}) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              if (fail) throw new Error('D1 is down');
              calls.push({ sql, args });
              return { meta: { changes } };
            },
          };
        },
      };
    },
  };
}

function post(body, { path = SKAN_PATH, headers = {} } = {}) {
  return new Request('https://whitecatfamily.com' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// The row's column values as an object, keyed by the INSERT's column list.
function insertedRow(db) {
  assert.equal(db.calls.length, 1, 'exactly one INSERT');
  const { sql, args } = db.calls[0];
  const cols = sql.match(/\(([^)]+)\)\s*VALUES/i)[1].split(',').map((c) => c.trim());
  return Object.fromEntries(cols.map((c, i) => [c, args[i]]));
}

test('the path is the one Apple posts to, with or without the trailing slash', () => {
  assert.equal(SKAN_PATH, '/.well-known/skadnetwork/report-attribution/');
  assert.ok(isSkanPath('/.well-known/skadnetwork/report-attribution/'));
  assert.ok(isSkanPath('/.well-known/skadnetwork/report-attribution'));
  assert.ok(!isSkanPath('/.well-known/skadnetwork/'));
  assert.ok(!isSkanPath('/.well-known/security.txt'));
});

test('4.0 signed string: Apple field order, source-domain for a web ad, booleans as text', () => {
  assert.equal(
    signedString(V4_HIGH),
    ['4.0', 'com.example', '5239', '525463029', '6aafb7a5-0170-41b5-bbe4-fe71dedf1e30', 'false',
      'example.com', '1', 'true', '0'].join(SEP),
  );
});

test('3.0 and 2.2 signed strings use campaign-id and leave out what the version lacks', () => {
  assert.equal(
    signedString(V3_WIN),
    ['3.0', 'example123.skadnetwork', '42', '525463029', '6aafb7a5-0170-41b5-bbe4-fe71dedf1e28', 'true',
      '1234567891', '1', 'true'].join(SEP),
  );
  assert.equal(
    signedString(V22),
    ['2.2', 'com.example', '42', '525463029', '6aafb7a5-0170-41b5-bbe4-fe71dedf1e28', 'true',
      '1234567891', '1'].join(SEP),
  );
});

test("Apple's published examples verify with Apple's key", async () => {
  assert.equal(await verifyPostback(V4_HIGH), true);
  assert.equal(await verifyPostback(V4_LOW), true);
  assert.equal(await verifyPostback(V3_WIN), true);
  assert.equal(await verifyPostback(V22), true);
});

test('a changed field or a missing or garbage signature fails', async () => {
  assert.equal(await verifyPostback({ ...V4_HIGH, 'source-identifier': '5240' }), false);
  assert.equal(await verifyPostback({ ...V4_HIGH, 'attribution-signature': undefined }), false);
  assert.equal(await verifyPostback({ ...V4_HIGH, 'attribution-signature': 'not base64 !!' }), false);
  assert.equal(await verifyPostback({ ...V4_HIGH, 'attribution-signature': 'MEUCIA==' }), false);
});

test('versions 1.0 and 2.0 (P-192 key, not checkable here) report null, not a verdict', async () => {
  assert.equal(await verifyPostback({ ...V22, version: '2.0' }), null);
  assert.equal(await verifyPostback({ ...V22, version: undefined }), null);
});

test('a signed postback is stored with its fields, the raw body and a received time', async () => {
  const db = fakeDb();
  const res = await handleSkadnetwork({ request: post(V4_LOW), env: { DB: db } });
  assert.equal(res.status, 200);
  const row = insertedRow(db);
  assert.equal(row.version, '4.0');
  assert.equal(row.ad_network_id, 'com.example');
  assert.equal(row.source_identifier, '39');
  assert.equal(row.app_id, '525463029');
  assert.equal(row.transaction_id, '6aafb7a5-0170-41b5-bbe4-fe71dedf1e31');
  assert.equal(row.postback_sequence_index, 0);
  assert.equal(row.redownload, 0);
  assert.equal(row.did_win, 1);
  assert.equal(row.fidelity_type, 1);
  assert.equal(row.conversion_value, null);
  assert.equal(row.coarse_conversion_value, 'high');
  assert.equal(row.source_app_id, null);
  assert.equal(row.source_domain, 'example.com');
  assert.equal(row.signature_ok, 1);
  assert.deepEqual(JSON.parse(row.raw), V4_LOW);
  assert.match(row.received_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/);
  assert.match(db.calls[0].sql, /INSERT OR IGNORE INTO skan_postback/);
});

test('older versions file campaign-id as the source identifier', async () => {
  const db = fakeDb();
  await handleSkadnetwork({ request: post(V3_WIN), env: { DB: db } });
  const row = insertedRow(db);
  assert.equal(row.source_identifier, '42');
  assert.equal(row.source_app_id, '1234567891');
  assert.equal(row.conversion_value, 20);
  assert.equal(row.postback_sequence_index, 0, 'no index before 4.0 = the only postback');
});

test('an unsigned or forged postback is kept but marked signature_ok = 0, still 200', async () => {
  const db = fakeDb();
  const res = await handleSkadnetwork({
    request: post({ ...V4_HIGH, 'source-identifier': '9999' }),
    env: { DB: db },
  });
  assert.equal(res.status, 200);
  assert.equal(insertedRow(db).signature_ok, 0);
});

test('a repeat of the same report (Apple retries) answers 200 and adds nothing', async () => {
  const db = fakeDb({ changes: 0 });
  const res = await handleSkadnetwork({ request: post(V4_HIGH), env: { DB: db } });
  assert.equal(res.status, 200);
});

test('not JSON, or JSON that is not an object, is refused with 400 and not stored', async () => {
  for (const body of ['hello', '[1,2]', '42', 'null']) {
    const db = fakeDb();
    const res = await handleSkadnetwork({ request: post(body), env: { DB: db } });
    assert.equal(res.status, 400, body);
    assert.equal(db.calls.length, 0, body);
  }
});

test('a body over 16 KB is refused with 413 and not stored', async () => {
  const db = fakeDb();
  const big = { ...V4_HIGH, padding: 'x'.repeat(17 * 1024) };
  const res = await handleSkadnetwork({ request: post(big), env: { DB: db } });
  assert.equal(res.status, 413);
  assert.equal(db.calls.length, 0);
});

test('when the database fails the answer is 500, so Apple sends it again later', async () => {
  const res = await handleSkadnetwork({ request: post(V4_HIGH), env: { DB: fakeDb({ fail: true }) } });
  assert.equal(res.status, 500);
  const none = await handleSkadnetwork({ request: post(V4_HIGH), env: {} });
  assert.equal(none.status, 500);
});

test('the site middleware hands a POST on the path to the receiver, not to the page code', async () => {
  const db = fakeDb();
  let nextCalled = false;
  const res = await middleware({
    request: post(V4_HIGH),
    env: { DB: db },
    next: async () => {
      nextCalled = true;
      return new Response('static', { status: 405 });
    },
  });
  assert.equal(nextCalled, false);
  assert.equal(res.status, 200);
  assert.equal(db.calls.length, 1);
});

test('the site middleware still serves everything else, e.g. a GET on the path', async () => {
  let nextCalled = false;
  await middleware({
    request: new Request('https://whitecatfamily.com' + SKAN_PATH, { method: 'GET' }),
    env: { DB: fakeDb(), EU_LAUNCH_ENABLED: 'false' },
    next: async () => {
      nextCalled = true;
      return new Response('static');
    },
  });
  assert.equal(nextCalled, true);
});

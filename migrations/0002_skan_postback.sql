-- Apple's SKAdNetwork install reports: the copy of each WINNING install-validation
-- postback Apple POSTs to /.well-known/skadnetwork/report-attribution/
-- (functions/_skadnetwork.js). Anonymous by Apple's design: no user or device
-- data; we store no IP or header either. raw = the body exactly as received.
--   source_identifier = 4.0 "source-identifier", or "campaign-id" before 4.0
--   postback_sequence_index = 0 before 4.0 (one postback per install)
--   signature_ok = 1 Apple's signature verifies, 0 it does not (a test or a
--                  forged POST: never count it), NULL version 1.0 / 2.0 (not checkable)
-- Count recipe: docs/skadnetwork.md
CREATE TABLE skan_postback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL,
  version TEXT,
  ad_network_id TEXT,
  source_identifier TEXT,
  app_id TEXT,
  transaction_id TEXT,
  postback_sequence_index INTEGER NOT NULL DEFAULT 0,
  redownload INTEGER,
  did_win INTEGER,
  fidelity_type INTEGER,
  conversion_value INTEGER,
  coarse_conversion_value TEXT,
  source_app_id TEXT,
  source_domain TEXT,
  signature_ok INTEGER,
  raw TEXT NOT NULL,
  UNIQUE (transaction_id, postback_sequence_index)
);
CREATE INDEX skan_postback_received ON skan_postback (received_at);

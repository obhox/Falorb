-- Session recordings sent by the opt-in s.js script, one row per few seconds.
--
-- Kept for 30 days at most: a recording shows far more about a visitor than an
-- event does. Shorter project retention applies on top.
CREATE TABLE IF NOT EXISTS replay_chunks
(
    project_id    UInt32,
    recording_id  String,
    seq           UInt32,
    timestamp     DateTime64(3, 'UTC'),
    ended_at      DateTime64(3, 'UTC'),
    distinct_id   String,
    person_id     UUID,
    session_id    UUID,
    path          String,
    device_type   LowCardinality(String),
    browser       LowCardinality(String),
    country       LowCardinality(String),
    -- JSON array of rrweb events, already scrubbed.
    data          String CODEC(ZSTD(3))
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(timestamp)
ORDER BY (project_id, recording_id, seq)
TTL toDateTime(timestamp) + INTERVAL 30 DAY;

-- Click positions for heatmaps, sent by the opt-in h.js script.
--
-- Kept out of `events` on purpose: there are many of them per visit, and they
-- must not count as activity in visitor, event or bounce figures.
CREATE TABLE IF NOT EXISTS clicks
(
    project_id   UInt32,
    timestamp    DateTime64(3, 'UTC'),
    distinct_id  String,
    person_id    UUID,
    session_id   UUID,
    host         LowCardinality(String),
    path         String,
    device_type  LowCardinality(String),
    -- Both in thousandths of the page width, so a map keeps its proportions
    -- across screen sizes.
    x            UInt16,
    y            UInt32,
    element      String
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(timestamp)
ORDER BY (project_id, path, timestamp)
TTL toDateTime(timestamp) + INTERVAL 13 MONTH;

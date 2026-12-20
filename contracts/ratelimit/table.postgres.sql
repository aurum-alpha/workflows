-- designs/085-rate-limiting.md: the SQL store's counters, one row per
-- counter key and one instant per row. A product's migration carries this
-- file verbatim and substitutes the role placeholder. The table is unlogged:
-- a crash forgets the counters, which a rate limit can afford, and a write
-- skips the WAL. The counter is an HMAC, so the table holds no address and no
-- key. A row whose instant has passed holds nothing, and the store deletes it.
CREATE UNLOGGED TABLE rate_limit_counters (
    counter     char(64)       PRIMARY KEY CHECK (counter ~ '^[0-9a-f]{64}$'),
    arrives_at  timestamptz(6) NOT NULL
);

CREATE INDEX rate_limit_counters_arrives_idx ON rate_limit_counters (arrives_at);

-- The request path applies the rule and prunes passed counters itself.
GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limit_counters TO <application_role>;

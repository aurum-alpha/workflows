-- designs/085-rate-limiting.md: the SQL store's counters, one row per
-- counter key and one instant per row, for MySQL 8. A product's migration
-- carries this file verbatim and substitutes the user placeholder. The
-- counter is an HMAC, so the table holds no address and no key. A row whose
-- instant has passed holds nothing, and the store deletes it.
CREATE TABLE rate_limit_counters (
    counter     CHAR(64)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    arrives_at  DATETIME(6)  NOT NULL,
    CONSTRAINT rate_limit_counters_counter CHECK (REGEXP_LIKE(counter, '^[0-9a-f]{64}$', 'c')),
    INDEX rate_limit_counters_arrives_idx (arrives_at)
) ENGINE = InnoDB;

-- The request path applies the rule and prunes passed counters itself.
GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limit_counters TO '<application_user>'@'%';

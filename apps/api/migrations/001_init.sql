-- IfTomorrow sync service, initial schema.
--
-- Read this table list as a statement of intent: there is no users table, no
-- email column, no device registry and no plaintext column anywhere. A vault is
-- an opaque identifier and an opaque blob. If a future migration adds a column
-- that identifies a person or holds readable care content, the service has
-- changed category and the privacy claims in README.md stop being true.

CREATE TABLE IF NOT EXISTS vaults (
    -- Client-generated, 32 lowercase hex characters. Carries no meaning.
    vault_id         TEXT PRIMARY KEY CHECK (vault_id ~ '^[0-9a-f]{32}$'),
    -- SHA-256 of the access key. The key itself is shown to the client once
    -- and never stored, so a database copy does not grant access to a vault.
    access_key_hash  TEXT NOT NULL CHECK (access_key_hash ~ '^[0-9a-f]{64}$'),
    -- Incremented on every write. The basis of compare-and-set concurrency.
    version          BIGINT NOT NULL DEFAULT 1 CHECK (version > 0),
    -- The sealed envelope: {format, salt, iv, data}. Opaque to this service.
    envelope         JSONB NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT envelope_is_sealed CHECK (
        envelope ?& ARRAY['format', 'salt', 'iv', 'data']
        AND envelope->>'format' IN ('IfTomorrow-1', 'IfTomorrow-2', 'IfTomorrow-3')
        -- Exactly four keys. A fifth would mean something unsealed got through
        -- the application guard, so the database refuses it as well.
        AND (SELECT count(*) FROM jsonb_object_keys(envelope)) = 4
    )
);

CREATE TABLE IF NOT EXISTS handovers (
    -- Single-use collection token, 32 lowercase hex characters.
    token        TEXT PRIMARY KEY CHECK (token ~ '^[0-9a-f]{32}$'),
    envelope     JSONB NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Handovers are short-lived by design; nothing is kept indefinitely.
    expires_at   TIMESTAMPTZ NOT NULL,
    -- Set when collected. A handover can be taken exactly once.
    collected_at TIMESTAMPTZ,

    CONSTRAINT handover_is_sealed CHECK (
        envelope ?& ARRAY['format', 'salt', 'iv', 'data']
        AND (SELECT count(*) FROM jsonb_object_keys(envelope)) = 4
    ),
    CONSTRAINT handover_expires_after_creation CHECK (expires_at > created_at)
);

-- The only index we want: finding what to delete. Deliberately no index on
-- envelope contents.
CREATE INDEX IF NOT EXISTS handovers_expires_at_idx ON handovers (expires_at);

-- =============================================================================
-- 0002 — Phase 3A: workspaces (demo isolation), archiving, revenue-margin rule,
--        staleness tracking and richer evaluation snapshots.
-- =============================================================================

-- Workspaces. An organization doubles as an isolated workspace. Demo visitors get
-- their own organization, identified by a random token whose SHA-256 hash is stored
-- (the raw token is never stored, like a password).
ALTER TABLE organizations
    ADD COLUMN workspace_token_hash TEXT UNIQUE,
    ADD COLUMN expires_at           TIMESTAMPTZ,
    ADD COLUMN last_seen_at         TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX idx_organizations_expires ON organizations (expires_at) WHERE expires_at IS NOT NULL;

-- Archiving is a soft delete: archived initiatives leave the dashboard but keep history.
ALTER TABLE initiatives ADD COLUMN archived_at TIMESTAMPTZ;
CREATE INDEX idx_initiatives_active ON initiatives (organization_id) WHERE archived_at IS NULL;

-- Revenue is not profit: no default margin. NULL margin + non-zero revenue impact
-- => evaluation is marked incomplete by the engine.
ALTER TABLE financial_assumptions ALTER COLUMN revenue_margin DROP DEFAULT;
ALTER TABLE financial_assumptions ALTER COLUMN revenue_margin DROP NOT NULL;
UPDATE financial_assumptions SET revenue_margin = NULL
    WHERE revenue_margin = 1 AND annual_revenue_impact <> 0;   -- old implicit 100% becomes "not provided"

-- Staleness: an evaluation is stale when settings changed after it ran.
ALTER TABLE criteria_sets ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE recommendation_settings ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE scenarios ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Richer, still immutable, evaluation snapshots (columns used by dashboard queries).
ALTER TABLE evaluation_runs
    ADD COLUMN scenario_name        TEXT,
    ADD COLUMN horizon_years        SMALLINT,
    ADD COLUMN implementation_cost  NUMERIC(16,2),
    ADD COLUMN annual_benefit       NUMERIC(16,2),
    ADD COLUMN annual_operating_cost NUMERIC(16,2),
    ADD COLUMN total_net_benefit    NUMERIC(16,2),
    ADD COLUMN financials_complete  BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN max_risk_level       TEXT CHECK (max_risk_level IN ('None', 'Low', 'Medium', 'High', 'Critical')),
    ADD COLUMN result_snapshot      JSONB;            -- full engine output for the detail page
ALTER TABLE evaluation_runs ALTER COLUMN roi TYPE NUMERIC(14,4);
ALTER TABLE evaluation_runs ALTER COLUMN irr TYPE NUMERIC(14,4);

-- History must survive edits: deleting a scenario must not delete past runs (already SET NULL),
-- and initiative deletion is the only path that removes history (explicit user action).

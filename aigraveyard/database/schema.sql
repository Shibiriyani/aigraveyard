-- =============================================================================
-- AIgraveyard — PostgreSQL schema (v0.1, historical)
-- NOTE: this is the original Phase 2 design, kept for reference. The live schema is built by
-- the Alembic migrations in backend/migrations (0001 = this file, 0002 = Phase 3A changes).
-- See database/schema_current.sql for the generated, up-to-date result.
-- Target: PostgreSQL 15+ (works on Supabase).
-- Design notes: docs/04-database-design.md
--
-- Principles
--   * Normalised to 3NF: each fact is stored once (e.g. criteria are a catalogue,
--     weights live in criteria sets, scores reference both).
--   * Inputs are the source of truth; calculated results are only stored as
--     immutable snapshots in evaluation_runs (audit history), never edited.
--   * Ranges the business rules require are enforced with CHECK constraints so
--     bad data cannot get in even if the API has a bug.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- -----------------------------------------------------------------------------
-- Identity and tenancy
-- -----------------------------------------------------------------------------

CREATE TABLE users (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_subject     TEXT UNIQUE,                 -- Supabase auth.users.id; NULL in local/demo mode
    email            TEXT NOT NULL UNIQUE,
    display_name     TEXT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
    -- Deliberately no phone, address, job title etc.: collect only what the app needs.
);

CREATE TABLE organizations (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name             TEXT NOT NULL,
    industry         TEXT,
    is_sample        BOOLEAN NOT NULL DEFAULT FALSE,  -- TRUE = fictional demo data
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
    organization_id  UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('owner', 'analyst', 'viewer')),
    PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE departments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id  UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    UNIQUE (organization_id, name)
);

-- -----------------------------------------------------------------------------
-- AI initiatives (the opportunity inventory)
-- -----------------------------------------------------------------------------

CREATE TABLE initiatives (
    id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id            UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    department_id              UUID REFERENCES departments(id) ON DELETE SET NULL,
    name                       TEXT NOT NULL,
    business_problem           TEXT NOT NULL,
    proposed_solution          TEXT NOT NULL,
    existing_process           TEXT,
    expected_benefits          TEXT,
    timeline_months            INTEGER CHECK (timeline_months BETWEEN 1 AND 120),
    data_availability          TEXT,
    technical_complexity       TEXT CHECK (technical_complexity IN ('Low', 'Medium', 'High')),
    regulatory_considerations  TEXT,
    owner_name                 TEXT,             -- free text: an owner need not be an app user
    status                     TEXT NOT NULL DEFAULT 'Draft'
                               CHECK (status IN ('Draft', 'Under review', 'Approved', 'Rejected', 'On hold')),
    is_sample                  BOOLEAN NOT NULL DEFAULT FALSE,
    created_by                 UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);
CREATE INDEX idx_initiatives_org ON initiatives (organization_id);
CREATE INDEX idx_initiatives_department ON initiatives (department_id);

CREATE TABLE technologies (
    id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name  TEXT NOT NULL UNIQUE
);

-- Many-to-many: an initiative needs several technologies; a technology is reused.
CREATE TABLE initiative_technologies (
    initiative_id  UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    technology_id  UUID NOT NULL REFERENCES technologies(id) ON DELETE RESTRICT,
    PRIMARY KEY (initiative_id, technology_id)
);

-- -----------------------------------------------------------------------------
-- Weighted evaluation scorecard
-- -----------------------------------------------------------------------------

-- Global catalogue of criteria (seeded once; see seed below).
CREATE TABLE evaluation_criteria (
    id            SMALLSERIAL PRIMARY KEY,
    key           TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    direction     TEXT NOT NULL CHECK (direction IN ('higher_is_better', 'lower_is_better')),
    rating_guide  TEXT NOT NULL,
    sort_order    SMALLINT NOT NULL
);

-- A named weighting scheme; each organization can keep several and mark one default.
CREATE TABLE criteria_sets (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id  UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    is_default       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);
-- At most one default set per organization.
CREATE UNIQUE INDEX uq_criteria_sets_default ON criteria_sets (organization_id) WHERE is_default;

CREATE TABLE criteria_weights (
    criteria_set_id  UUID NOT NULL REFERENCES criteria_sets(id) ON DELETE CASCADE,
    criterion_id     SMALLINT NOT NULL REFERENCES evaluation_criteria(id) ON DELETE RESTRICT,
    weight           NUMERIC(5,2) NOT NULL CHECK (weight BETWEEN 0 AND 100),
    PRIMARY KEY (criteria_set_id, criterion_id)
);

-- Weights in a set must total exactly 100. Checked at COMMIT (deferred) so a
-- transaction can update several weights before the total is validated.
CREATE FUNCTION check_weights_total() RETURNS TRIGGER AS $$
DECLARE
    set_id UUID := COALESCE(NEW.criteria_set_id, OLD.criteria_set_id);
    total  NUMERIC;
BEGIN
    SELECT COALESCE(SUM(weight), 0) INTO total FROM criteria_weights WHERE criteria_set_id = set_id;
    IF EXISTS (SELECT 1 FROM criteria_sets WHERE id = set_id) AND total <> 100 THEN
        RAISE EXCEPTION 'Weights for criteria set % total %, expected 100', set_id, total;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_weights_total
    AFTER INSERT OR UPDATE OR DELETE ON criteria_weights
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION check_weights_total();

-- Current raw rating of each criterion for each initiative.
CREATE TABLE evaluation_scores (
    initiative_id  UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    criterion_id   SMALLINT NOT NULL REFERENCES evaluation_criteria(id) ON DELETE RESTRICT,
    raw_score      NUMERIC(4,2) NOT NULL CHECK (raw_score BETWEEN 1 AND 10),
    rationale      TEXT,                 -- why the evaluator chose this score
    scored_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    scored_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (initiative_id, criterion_id)
);

-- -----------------------------------------------------------------------------
-- Scenarios and financial assumptions
-- -----------------------------------------------------------------------------

CREATE TABLE scenarios (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    initiative_id  UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    name           TEXT NOT NULL,
    scenario_type  TEXT NOT NULL CHECK (scenario_type IN ('base', 'optimistic', 'pessimistic', 'custom')),
    description    TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (initiative_id, name)
);
-- Exactly one base case per initiative (the others are variations of it).
CREATE UNIQUE INDEX uq_scenarios_one_base ON scenarios (initiative_id) WHERE scenario_type = 'base';

-- 1:1 with scenarios. Mirrors backend/app/engine/finance.py::FinancialInputs.
CREATE TABLE financial_assumptions (
    scenario_id                  UUID PRIMARY KEY REFERENCES scenarios(id) ON DELETE CASCADE,
    implementation_cost          NUMERIC(14,2) NOT NULL CHECK (implementation_cost >= 0),
    monthly_operating_cost       NUMERIC(14,2) NOT NULL CHECK (monthly_operating_cost >= 0),
    annual_savings               NUMERIC(14,2) NOT NULL,          -- may be negative
    annual_revenue_impact        NUMERIC(14,2) NOT NULL DEFAULT 0, -- may be negative
    revenue_margin               NUMERIC(5,4) NOT NULL DEFAULT 1 CHECK (revenue_margin BETWEEN 0 AND 1),
    adoption_rate                NUMERIC(5,4) NOT NULL DEFAULT 1 CHECK (adoption_rate BETWEEN 0 AND 1),
    productivity_multiplier      NUMERIC(5,4) NOT NULL DEFAULT 1 CHECK (productivity_multiplier BETWEEN 0 AND 3),
    implementation_delay_months  INTEGER NOT NULL DEFAULT 0 CHECK (implementation_delay_months BETWEEN 0 AND 120),
    discount_rate                NUMERIC(5,4) NOT NULL DEFAULT 0.10 CHECK (discount_rate >= 0 AND discount_rate < 1),
    horizon_years                SMALLINT NOT NULL DEFAULT 5 CHECK (horizon_years BETWEEN 1 AND 10),
    assumption_notes             TEXT,
    updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Risk assessment
-- -----------------------------------------------------------------------------

CREATE TABLE risk_categories (
    key                 TEXT PRIMARY KEY,
    name                TEXT NOT NULL UNIQUE,
    default_mitigation  TEXT NOT NULL
);

CREATE TABLE risk_assessments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    initiative_id    UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    category_key     TEXT NOT NULL REFERENCES risk_categories(key) ON DELETE RESTRICT,
    probability      SMALLINT NOT NULL CHECK (probability BETWEEN 1 AND 5),
    impact           SMALLINT NOT NULL CHECK (impact BETWEEN 1 AND 5),
    severity         SMALLINT GENERATED ALWAYS AS (probability * impact) STORED,
    status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'mitigating', 'resolved')),
    mitigation_plan  TEXT,
    owner_name       TEXT,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (initiative_id, category_key)
);
CREATE INDEX idx_risk_open_severity ON risk_assessments (initiative_id, severity) WHERE status <> 'resolved';

-- -----------------------------------------------------------------------------
-- Recommendation settings (configurable thresholds and guardrails)
-- -----------------------------------------------------------------------------

CREATE TABLE recommendation_settings (
    organization_id                  UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    pursue_threshold                 NUMERIC(5,2) NOT NULL DEFAULT 75,
    pilot_threshold                  NUMERIC(5,2) NOT NULL DEFAULT 60,
    reassess_threshold               NUMERIC(5,2) NOT NULL DEFAULT 40,
    require_positive_npv_for_pursue  BOOLEAN NOT NULL DEFAULT TRUE,
    critical_risk_override           BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (0 <= reassess_threshold AND reassess_threshold < pilot_threshold
           AND pilot_threshold < pursue_threshold AND pursue_threshold <= 100)
);

-- -----------------------------------------------------------------------------
-- Evaluation history (immutable snapshots) and outputs
-- -----------------------------------------------------------------------------

-- Every time an initiative is evaluated, the inputs and headline results are
-- frozen here. This is the audit trail: "what did we know, and what did the
-- model say, on that date?" Rows are never updated.
CREATE TABLE evaluation_runs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    initiative_id     UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    scenario_id       UUID REFERENCES scenarios(id) ON DELETE SET NULL,
    criteria_set_id   UUID REFERENCES criteria_sets(id) ON DELETE SET NULL,
    run_by            UUID REFERENCES users(id) ON DELETE SET NULL,
    run_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    engine_version    TEXT NOT NULL,                 -- formulas can change; record which ran
    weighted_score    NUMERIC(6,2) NOT NULL CHECK (weighted_score BETWEEN 0 AND 100),
    npv               NUMERIC(16,2),
    roi               NUMERIC(10,4),                 -- NULL when undefined (zero investment)
    irr               NUMERIC(10,4),                 -- NULL when undefined / not unique
    payback_years     NUMERIC(6,2),                  -- NULL when not reached
    average_risk_severity NUMERIC(5,2),
    inputs_snapshot   JSONB NOT NULL,                -- scores, weights, assumptions, risks, thresholds
    score_breakdown   JSONB NOT NULL                 -- per-criterion contributions + explanations
);
CREATE INDEX idx_runs_initiative_time ON evaluation_runs (initiative_id, run_at DESC);

CREATE TABLE financial_projections (
    evaluation_run_id   UUID NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
    year                SMALLINT NOT NULL CHECK (year BETWEEN 1 AND 10),
    live_fraction       NUMERIC(5,4) NOT NULL,
    benefits            NUMERIC(16,2) NOT NULL,
    operating_costs     NUMERIC(16,2) NOT NULL,
    net_cash_flow       NUMERIC(16,2) NOT NULL,
    cumulative_cash_flow NUMERIC(16,2) NOT NULL,
    present_value       NUMERIC(16,2) NOT NULL,
    PRIMARY KEY (evaluation_run_id, year)
);

CREATE TABLE recommendations (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evaluation_run_id  UUID NOT NULL UNIQUE REFERENCES evaluation_runs(id) ON DELETE CASCADE,
    status             TEXT NOT NULL CHECK (status IN ('Pursue', 'Pilot first', 'Reassess', 'Do not pursue')),
    base_status        TEXT NOT NULL CHECK (base_status IN ('Pursue', 'Pilot first', 'Reassess', 'Do not pursue')),
    reasons            JSONB NOT NULL,
    overrides          JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reports (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    initiative_id      UUID REFERENCES initiatives(id) ON DELETE CASCADE,   -- NULL = portfolio report
    evaluation_run_id  UUID REFERENCES evaluation_runs(id) ON DELETE SET NULL,
    format             TEXT NOT NULL CHECK (format IN ('pdf', 'csv')),
    storage_path       TEXT NOT NULL,
    generated_by       UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Reference data
-- -----------------------------------------------------------------------------

INSERT INTO evaluation_criteria (key, name, direction, rating_guide, sort_order) VALUES
 ('business_impact',           'Business impact',              'higher_is_better', '1 = negligible effect on strategic goals, 10 = transforms a core business outcome', 1),
 ('financial_return',          'Financial return',             'higher_is_better', '1 = no credible return, 10 = strong, well-evidenced return', 2),
 ('technical_feasibility',     'Technical feasibility',        'higher_is_better', '1 = unproven technology, 10 = mature, proven technology', 3),
 ('customer_value',            'Customer value',               'higher_is_better', '1 = customers will not notice, 10 = clear improvement customers value', 4),
 ('organizational_readiness',  'Organizational readiness',     'higher_is_better', '1 = no sponsor, skills or change capacity, 10 = all in place', 5),
 ('implementation_complexity', 'Implementation complexity',    'lower_is_better',  '1 = simple, 10 = extremely complex', 6),
 ('data_readiness',            'Data readiness',               'higher_is_better', '1 = data missing or unusable, 10 = clean, accessible, governed data', 7),
 ('risk_and_compliance',       'Risk and compliance exposure', 'lower_is_better',  '1 = minimal exposure, 10 = severe regulatory or ethical exposure', 8);

INSERT INTO risk_categories (key, name, default_mitigation) VALUES
 ('data_privacy',           'Data privacy',                'Minimise personal data sent to the model, run a privacy impact assessment, and confirm data-processing terms with any vendor.'),
 ('cybersecurity',          'Cybersecurity',               'Threat-model the integration (including prompt injection), restrict model permissions, and add logging and monitoring.'),
 ('regulatory_compliance',  'Regulatory compliance',       'Get a legal/compliance review before launch, document model decisions, and keep a human accountable for regulated outcomes.'),
 ('accuracy_hallucination', 'Hallucinations and accuracy', 'Ground outputs in approved sources, measure accuracy on a test set before launch, and keep human review for high-stakes outputs.'),
 ('employee_adoption',      'Employee adoption',           'Involve end users in design, run a pilot with champions, and fund training and change management.'),
 ('vendor_dependency',      'Vendor dependency',           'Abstract the model behind an internal interface, negotiate exit and data-portability terms, and evaluate a second provider.'),
 ('integration_complexity', 'Integration complexity',      'Map every system touchpoint early, prototype the hardest integration first, and phase the rollout.'),
 ('data_quality',           'Data quality',                'Profile the data before building, assign data owners, and set quality thresholds the pipeline must meet.'),
 ('ethical_concerns',       'Ethical concerns',            'Test for bias across affected groups, publish an internal use policy, and provide a route to contest automated decisions.'),
 ('financial_uncertainty',  'Financial uncertainty',       'Run pessimistic scenarios, stage funding behind pilot milestones, and track realised benefits against the business case.');

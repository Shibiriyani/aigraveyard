# Database Design

Source of truth: the Alembic migrations in [`backend/migrations`](../backend/migrations): `0001_initial.sql` (the v0.1 design, also in `database/schema.sql`) and `0002_phase3a.sql`. The generated result is [`database/schema_current.sql`](../database/schema_current.sql). PostgreSQL 15+, Supabase-compatible. The schema has been loaded into PostgreSQL 16, and [`database/tests/constraint_checks.sql`](../database/tests/constraint_checks.sql) checks that the business-rule constraints reject invalid data.

## 1. Entity relationship diagram

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : "belongs to"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ORGANIZATIONS ||--o{ DEPARTMENTS : has
    ORGANIZATIONS ||--o{ INITIATIVES : owns
    ORGANIZATIONS ||--o{ CRITERIA_SETS : configures
    ORGANIZATIONS ||--|| RECOMMENDATION_SETTINGS : configures
    ORGANIZATIONS ||--o{ REPORTS : produces
    DEPARTMENTS ||--o{ INITIATIVES : sponsors
    INITIATIVES ||--o{ INITIATIVE_TECHNOLOGIES : requires
    TECHNOLOGIES ||--o{ INITIATIVE_TECHNOLOGIES : "used in"
    CRITERIA_SETS ||--|{ CRITERIA_WEIGHTS : contains
    EVALUATION_CRITERIA ||--o{ CRITERIA_WEIGHTS : weighted
    EVALUATION_CRITERIA ||--o{ EVALUATION_SCORES : rated
    INITIATIVES ||--o{ EVALUATION_SCORES : receives
    INITIATIVES ||--|{ SCENARIOS : "modelled as"
    SCENARIOS ||--|| FINANCIAL_ASSUMPTIONS : has
    INITIATIVES ||--o{ RISK_ASSESSMENTS : faces
    RISK_CATEGORIES ||--o{ RISK_ASSESSMENTS : classifies
    INITIATIVES ||--o{ EVALUATION_RUNS : "evaluated in"
    EVALUATION_RUNS ||--|{ FINANCIAL_PROJECTIONS : projects
    EVALUATION_RUNS ||--|| RECOMMENDATIONS : yields
    EVALUATION_RUNS ||--o{ REPORTS : "reported in"

    INITIATIVES {
        uuid id PK
        uuid organization_id FK
        uuid department_id FK
        text name
        text status
        bool is_sample
    }
    FINANCIAL_ASSUMPTIONS {
        uuid scenario_id PK_FK
        numeric implementation_cost
        numeric monthly_operating_cost
        numeric annual_savings
        numeric adoption_rate
        numeric discount_rate
        smallint horizon_years
    }
    RISK_ASSESSMENTS {
        uuid id PK
        uuid initiative_id FK
        text category_key FK
        smallint probability
        smallint impact
        smallint severity "generated"
        text status
    }
    EVALUATION_RUNS {
        uuid id PK
        uuid initiative_id FK
        numeric weighted_score
        numeric npv
        jsonb inputs_snapshot
    }
```

## 2. How the brief's entities map to tables

| Brief entity | Table(s) | Note |
|---|---|---|
| Users | `users`, `organization_members` | Membership carries the role (owner/analyst/viewer) |
| Organizations | `organizations`, `departments` | `is_sample` flags fictional data |
| AI initiatives | `initiatives`, `technologies`, `initiative_technologies` | Technologies normalised (many-to-many) |
| Evaluation criteria | `evaluation_criteria`, `criteria_sets`, `criteria_weights` | Catalogue vs weighting scheme kept separate |
| Evaluation scores | `evaluation_scores` | One row per initiative × criterion |
| Scenarios | `scenarios` | Exactly one `base` per initiative (partial unique index) |
| Financial projections | `financial_assumptions` (inputs), `financial_projections` (outputs per run) | Inputs editable; outputs immutable |
| Risk assessments | `risk_categories`, `risk_assessments` | `severity` is a generated column |
| Recommendations | `recommendation_settings`, `recommendations` | Settings per org; recommendation per run |
| Reports | `reports` | Points to the run it was generated from |
| Evaluation history | `evaluation_runs` | Append-only snapshot of inputs + results |

## 3. Normalisation notes

- **1NF:** no repeating groups. Required technologies are rows in `initiative_technologies`, not a comma list.
- **2NF:** composite-key tables (`evaluation_scores`, `criteria_weights`) hold only facts about the whole key.
- **3NF:** criterion name and direction live once in `evaluation_criteria`; risk mitigation text lives once in `risk_categories`.
- **Deliberate denormalisation:** `evaluation_runs.inputs_snapshot` (JSONB) copies inputs on purpose. History must show what the inputs *were*, even after they are edited. This is a standard audit-log pattern.

## 4. Business rules enforced in the database

| Rule | Mechanism |
|---|---|
| Scores 1–10, probability/impact 1–5 | `CHECK` constraints |
| Weights in a set total 100 | Deferred constraint trigger `trg_weights_total` (checked at COMMIT) |
| One default weight set per org | Partial unique index `uq_criteria_sets_default` |
| One base scenario per initiative | Partial unique index `uq_scenarios_one_base` |
| Thresholds ordered `reassess < pilot < pursue` | Table `CHECK` on `recommendation_settings` |
| Severity always = probability × impact | `GENERATED ALWAYS AS … STORED` |
| Costs non-negative; adoption/margin 0–1; horizon 1–10 | `CHECK` constraints on `financial_assumptions` |

## 5. Data dictionary (core tables)

### initiatives
| Column | Type | Constraint | Description |
|---|---|---|---|
| id | uuid | PK | |
| organization_id | uuid | FK → organizations, NOT NULL | Tenant |
| department_id | uuid | FK → departments | Sponsoring department |
| name | text | NOT NULL, unique per org | Project name |
| business_problem / proposed_solution | text | NOT NULL | |
| existing_process, expected_benefits, data_availability, regulatory_considerations | text | | Free-text context |
| timeline_months | int | 1–120 | Implementation timeline |
| technical_complexity | text | Low/Medium/High | Descriptive label (the scored rating is in `evaluation_scores`) |
| owner_name | text | | Project owner (need not be an app user) |
| status | text | Draft/Under review/Approved/Rejected/On hold | Evaluation status |
| is_sample | bool | default false | Marks fictional demo data |

### financial_assumptions
| Column | Type | Constraint | Description |
|---|---|---|---|
| scenario_id | uuid | PK, FK → scenarios | 1:1 with scenario |
| implementation_cost | numeric(14,2) | ≥ 0 | One-time cost at t = 0 |
| monthly_operating_cost | numeric(14,2) | ≥ 0 | From go-live |
| annual_savings | numeric(14,2) | any | At full adoption |
| annual_revenue_impact | numeric(14,2) | any | At full adoption |
| revenue_margin | numeric(5,4) | 0–1 | Share of revenue that is profit |
| adoption_rate | numeric(5,4) | 0–1 | Share of benefit realised |
| productivity_multiplier | numeric(5,4) | 0–3 | Scenario lever on savings |
| implementation_delay_months | int | 0–120 | Months before go-live |
| discount_rate | numeric(5,4) | 0 ≤ r < 1 | Annual |
| horizon_years | smallint | 1–10 | Analysis period |

### evaluation_runs
| Column | Type | Description |
|---|---|---|
| id | uuid PK | |
| initiative_id / scenario_id / criteria_set_id | uuid FK | What was evaluated, under which assumptions and weights |
| engine_version | text | Formula version, so old runs stay interpretable |
| weighted_score, npv, roi, irr, payback_years | numeric | Headline results (`NULL` where undefined) |
| inputs_snapshot, score_breakdown | jsonb | Frozen inputs and per-criterion explanation |

Remaining tables are documented inline in `schema.sql`.

## 6. Phase 3A changes (migration 0002)

| Change | Why |
|---|---|
| `organizations.workspace_token_hash`, `expires_at`, `last_seen_at` | Each demo visitor gets an isolated workspace; only the token's SHA-256 hash is stored |
| `initiatives.archived_at` | Archive as a soft delete: off the dashboard, history kept |
| `financial_assumptions.revenue_margin` nullable, no default | Revenue is not profit: a missing margin marks the evaluation incomplete instead of assuming 100% |
| `updated_at` on `criteria_sets`, `recommendation_settings`, `scenarios` | Detect stale evaluations after inputs or settings change |
| Extra `evaluation_runs` columns (`implementation_cost`, `annual_benefit`, `annual_operating_cost`, `total_net_benefit`, `horizon_years`, `financials_complete`, `max_risk_level`, `scenario_name`, `result_snapshot`) | Dashboard aggregates come from immutable snapshots with simple SQL; the detail page can show a past run exactly as it was |

Every migration has a matching `_down.sql`, and the suite has been run up → down → up.

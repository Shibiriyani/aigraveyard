ALTER TABLE evaluation_runs DROP COLUMN scenario_name, DROP COLUMN horizon_years, DROP COLUMN implementation_cost,
  DROP COLUMN annual_benefit, DROP COLUMN annual_operating_cost, DROP COLUMN total_net_benefit,
  DROP COLUMN financials_complete, DROP COLUMN max_risk_level, DROP COLUMN result_snapshot;
ALTER TABLE scenarios DROP COLUMN updated_at;
ALTER TABLE recommendation_settings DROP COLUMN updated_at;
ALTER TABLE criteria_sets DROP COLUMN updated_at;
UPDATE financial_assumptions SET revenue_margin = 1 WHERE revenue_margin IS NULL;
ALTER TABLE financial_assumptions ALTER COLUMN revenue_margin SET NOT NULL;
ALTER TABLE financial_assumptions ALTER COLUMN revenue_margin SET DEFAULT 1;
ALTER TABLE initiatives DROP COLUMN archived_at;
ALTER TABLE organizations DROP COLUMN workspace_token_hash, DROP COLUMN expires_at, DROP COLUMN last_seen_at;

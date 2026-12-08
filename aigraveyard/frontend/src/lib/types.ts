// Types mirror the FastAPI responses (backend/app/services/*). Numbers that can be
// mathematically undefined are `number | null` and must never be shown as 0.

export type Recommendation = "Pursue" | "Pilot first" | "Reassess" | "Do not pursue";
export type RiskLevel = "None" | "Low" | "Medium" | "High" | "Critical";

export interface FinancialAssumptions {
  implementation_cost: number;
  monthly_operating_cost: number;
  annual_savings: number;
  annual_revenue_impact: number;
  revenue_margin: number | null;
  adoption_rate: number;
  productivity_multiplier: number;
  implementation_delay_months: number;
  discount_rate: number;
  horizon_years: number;
  assumption_notes?: string | null;
}

export interface RiskRecord {
  category: string;
  probability: number;
  impact: number;
  severity?: number;
  status: "open" | "mitigating" | "resolved";
  mitigation_plan?: string | null;
  owner_name?: string | null;
}

export interface EvaluationSummary {
  run_id: string;
  run_at: string;
  score: number;
  roi: number | null;
  npv: number | null;
  irr: number | null;
  payback_years: number | null;
  risk_level: RiskLevel | null;
  recommendation: Recommendation | null;
  financials_complete: boolean;
  stale: boolean;
}

export interface InitiativeRow {
  id: string;
  name: string;
  department: string | null;
  status: string;
  is_sample: boolean;
  archived: boolean;
  investment: number | null;
  evaluation: EvaluationSummary | null;
  updated_at: string;
}

export interface InitiativeList {
  items: InitiativeRow[];
  total: number;
  page: number;
  page_size: number;
  departments: string[];
}

export interface Initiative {
  id: string;
  name: string;
  department: string | null;
  owner_name: string | null;
  business_problem: string;
  proposed_solution: string;
  existing_process: string | null;
  expected_benefits: string | null;
  technologies: string[];
  timeline_months: number | null;
  data_availability: string | null;
  technical_complexity: "Low" | "Medium" | "High" | null;
  regulatory_considerations: string | null;
  status: string;
  is_sample: boolean;
  archived: boolean;
  scores: Record<string, number>;
  financials: FinancialAssumptions | null;
  base_scenario_id: string | null;
  risks: RiskRecord[];
  completeness: { ready_to_evaluate: boolean; missing: string[]; missing_scores: string[] };
  latest_evaluation: { run_id: string; run_at: string; score: number; recommendation: Recommendation | null; stale: boolean } | null;
  updated_at: string;
}

export interface Contribution {
  key: string;
  name: string;
  raw_score: number;
  direction: "higher_is_better" | "lower_is_better";
  favourable_score: number;
  weight: number;
  points: number;
  max_points: number;
  explanation: string;
}

export interface YearRow {
  year: number;
  live_fraction: number;
  benefits: number;
  operating_costs: number;
  net_cash_flow: number;
  cumulative_cash_flow: number;
  discount_factor: number;
  present_value: number;
  cumulative_present_value: number;
}

export interface FinancialResult {
  inputs: FinancialAssumptions;
  annual_gross_benefit: number;
  annual_operating_cost: number;
  annual_net_benefit: number;
  total_net_benefit: number;
  roi: number | null;
  npv: number;
  irr: number | null;
  payback_years: number | null;
  discounted_payback_years: number | null;
  break_even_annual_net_benefit: number | null;
  break_even_adoption_rate: number | null;
  cash_flows: number[];
  projection: YearRow[];
  checkpoints: { year_3_cumulative_net: number; year_5_cumulative_net: number };
  complete: boolean;
  missing_assumptions: string[];
  notes: string[];
}

export interface AssessedRisk {
  category: string;
  name: string;
  probability: number;
  impact: number;
  severity: number;
  level: RiskLevel;
  status: string;
  suggested_mitigation: string;
  notes: string;
}

export interface EvaluationResult {
  score: { total: number; contributions: Contribution[]; weights: Record<string, number> };
  financials: FinancialResult;
  risks: { risks: AssessedRisk[]; average_severity: number | null; high_priority: string[]; unresolved_critical: string[]; has_unresolved_critical: boolean };
  recommendation: { status: Recommendation; base_status: Recommendation; score: number; reasons: string[]; overrides: string[] };
  max_risk_level: RiskLevel;
  strengths: string[];
  weaknesses: string[];
  key_assumptions: string[];
  scenario: { id: string; name: string; type: string };
  settings: { weights: Record<string, number>; thresholds: { pursue: number; pilot: number; reassess: number }; rules: Record<string, boolean> };
}

export interface EvaluationRun {
  run_id: string;
  run_at: string;
  engine_version: string;
  scenario_name: string | null;
  score: number;
  npv: number | null;
  roi: number | null;
  irr: number | null;
  payback_years: number | null;
  risk_level: RiskLevel | null;
  financials_complete: boolean;
  recommendation: Recommendation | null;
  weights: Record<string, number> | null;
  inputs_snapshot?: Record<string, unknown>;
  result?: EvaluationResult;
}

export interface MatrixPoint {
  id: string;
  name: string;
  department: string | null;
  score: number;
  business_impact: number | null;
  technical_feasibility: number | null;
  investment: number | null;
  recommendation: Recommendation | null;
  risk_level: RiskLevel | null;
  npv?: number | null;
  roi?: number | null;
}

export interface PortfolioSummary {
  total_initiatives: number;
  evaluated_initiatives: number;
  not_evaluated: number;
  stale_evaluations: number;
  incomplete_financials: number;
  total_investment: number;
  annual_benefit: number;
  annual_operating_cost: number;
  total_net_benefit: number;
  portfolio_roi: number | null;
  portfolio_roi_note: string | null;
  portfolio_npv: number;
  horizons_years: number[];
  average_score: number | null;
  high_risk: { id: string; name: string; risk_level: RiskLevel }[];
  recommendation_distribution: { status: Recommendation; count: number }[];
  top_ranked: MatrixPoint[];
  investment_by_department: { department: string; investment: number }[];
  benefits_vs_costs: { id: string; name: string; investment: number | null; annual_benefit: number | null; annual_operating_cost: number | null; total_net_benefit: number | null; horizon_years: number; horizon_benefits: number; horizon_costs: number }[];
  matrix: MatrixPoint[];
}

export interface Criterion {
  key: string;
  name: string;
  direction: "higher_is_better" | "lower_is_better";
  rating_guide: string;
  weight: number;
  default_weight: number;
  enabled: boolean;
}

export interface Settings {
  criteria: Criterion[];
  thresholds: { pursue: number; pilot: number; reassess: number };
  rules: { require_positive_npv_for_pursue: boolean; critical_risk_override: boolean };
  defaults: { weights: Record<string, number>; thresholds: { pursue: number; pilot: number; reassess: number } };
  updated_at: string;
}

export interface ScenarioItem {
  id: string;
  name: string;
  scenario_type: "base" | "optimistic" | "pessimistic" | "custom";
  description: string | null;
  assumptions: FinancialAssumptions | null;
  result: { npv: number; roi: number | null; irr: number | null; payback_years: number | null; annual_net_benefit: number; complete: boolean; score: number; recommendation: Recommendation; notes: string[] } | null;
  error: string[] | null;
}

export interface CompareItem {
  id: string;
  name: string;
  department: string | null;
  archived: boolean;
  evaluated: boolean;
  run_at?: string;
  stale?: boolean;
  score?: number;
  recommendation?: Recommendation | null;
  investment?: number | null;
  annual_benefit?: number | null;
  annual_operating_cost?: number | null;
  npv?: number | null;
  roi?: number | null;
  irr?: number | null;
  payback_years?: number | null;
  financials_complete?: boolean;
  horizon_years?: number;
  risk_level?: RiskLevel | null;
  average_risk_severity?: number | null;
  high_priority_risks?: string[];
  criteria?: { key: string; name: string; favourable_score: number; points: number; weight: number }[];
  overrides?: string[];
  notes?: string[];
}

export interface Methodology {
  engine_version: string;
  severity_bands: { level: RiskLevel; min: number; max: number }[];
  risk_categories: { key: string; name: string; mitigation: string }[];
  scenario_presets: Record<string, { cost: number; benefit: number; opex: number; adoption: number; delay: number }>;
}

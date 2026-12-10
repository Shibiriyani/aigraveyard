DROP TABLE IF EXISTS reports, recommendations, financial_projections, evaluation_runs, recommendation_settings,
  risk_assessments, risk_categories, financial_assumptions, scenarios, evaluation_scores, criteria_weights,
  criteria_sets, evaluation_criteria, initiative_technologies, technologies, initiatives, departments,
  organization_members, organizations, users CASCADE;
DROP FUNCTION IF EXISTS check_weights_total();

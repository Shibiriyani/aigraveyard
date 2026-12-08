-- Five statements below are DESIGNED TO FAIL (weights != 100, second default set, score of 11, second base scenario, unordered thresholds). Run on a fresh database:
--   createdb aig_test && psql -d aig_test -f ../schema.sql && psql -d aig_test -f constraint_checks.sql
\set ON_ERROR_STOP 0
INSERT INTO organizations (id,name,is_sample) VALUES ('00000000-0000-0000-0000-000000000001','Test org',true);
-- valid weight set totalling 100
BEGIN;
INSERT INTO criteria_sets (id,organization_id,name,is_default) VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000001','Default',true);
INSERT INTO criteria_weights SELECT '00000000-0000-0000-0000-0000000000a1', id, CASE key WHEN 'business_impact' THEN 25 WHEN 'financial_return' THEN 20 WHEN 'technical_feasibility' THEN 15 WHEN 'customer_value' THEN 15 WHEN 'organizational_readiness' THEN 10 ELSE 5 END FROM evaluation_criteria;
COMMIT;
SELECT 'valid set total' AS t, sum(weight) FROM criteria_weights;
-- invalid: change one weight -> should fail at commit
BEGIN; UPDATE criteria_weights SET weight=30 WHERE criterion_id=1; COMMIT;
-- second default set -> should fail
INSERT INTO criteria_sets (organization_id,name,is_default) VALUES ('00000000-0000-0000-0000-000000000001','Other',true);
INSERT INTO initiatives (id,organization_id,name,business_problem,proposed_solution) VALUES ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000001','X','p','s');
INSERT INTO evaluation_scores (initiative_id,criterion_id,raw_score) VALUES ('00000000-0000-0000-0000-0000000000b1',1,11);
INSERT INTO risk_assessments (initiative_id,category_key,probability,impact) VALUES ('00000000-0000-0000-0000-0000000000b1','regulatory_compliance',4,5);
SELECT 'severity' t, severity FROM risk_assessments;
INSERT INTO scenarios (initiative_id,name,scenario_type) VALUES ('00000000-0000-0000-0000-0000000000b1','Base','base');
INSERT INTO scenarios (initiative_id,name,scenario_type) VALUES ('00000000-0000-0000-0000-0000000000b1','Base 2','base');
INSERT INTO recommendation_settings (organization_id,pursue_threshold,pilot_threshold) VALUES ('00000000-0000-0000-0000-000000000001',50,60);

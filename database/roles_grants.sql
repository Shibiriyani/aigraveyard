-- =============================================================================
-- STEP 3 (after `alembic upgrade head` ran as aigraveyard_migrator), as admin or migrator.
-- Gives the runtime role row-level read/write only. Re-run after future migrations
-- (default privileges below also cover tables the migrator creates later).
-- =============================================================================
GRANT USAGE ON SCHEMA public TO aigraveyard_app;

-- Existing objects (if migrations already ran as the migrator)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO aigraveyard_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO aigraveyard_app;
REVOKE INSERT, UPDATE, DELETE ON alembic_version FROM aigraveyard_app;
-- Reference data is read-only for the app
REVOKE INSERT, UPDATE, DELETE ON evaluation_criteria, risk_categories FROM aigraveyard_app;

-- Future objects created by the migrator
ALTER DEFAULT PRIVILEGES FOR ROLE aigraveyard_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO aigraveyard_app;
ALTER DEFAULT PRIVILEGES FOR ROLE aigraveyard_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO aigraveyard_app;

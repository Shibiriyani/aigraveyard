-- =============================================================================
-- Least-privilege database roles for production.
--
--   aigraveyard_migrator  owns the schema; used ONLY to run `alembic upgrade head`.
--   aigraveyard_app       used by the running API: read/write rows, nothing else
--                         (cannot create/alter/drop tables, cannot change roles).
--
-- STEP 1 (before migrations), as a superuser/admin in the application database.
-- Then set passwords from your secret manager:
--   ALTER ROLE aigraveyard_migrator PASSWORD '...';
--   ALTER ROLE aigraveyard_app PASSWORD '...';
-- Never commit real passwords.
-- =============================================================================

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'aigraveyard_migrator') THEN
    CREATE ROLE aigraveyard_migrator LOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'aigraveyard_app') THEN
    CREATE ROLE aigraveyard_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- In the application database:
ALTER SCHEMA public OWNER TO aigraveyard_migrator;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
-- Migration 0001 needs pgcrypto; creating extensions requires admin rights, so do it here.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

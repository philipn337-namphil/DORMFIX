-- ADR-032 one-time role bootstrap. Run once per database by the database administrator account
-- (RDS master user), never by the application or the migration image:
--   psql -v ON_ERROR_STOP=1 -v migrator_password=... -v app_password=... -f bootstrap-roles.sql
-- Passwords come from the approved secret store and are passed as psql variables, never stored
-- in this file.

-- Database-level extensions need the administrator. V5 runs CREATE EXTENSION IF NOT EXISTS
-- btree_gist, which then finds it present and needs no privilege. A future migration that needs a
-- new extension must add it here first (and to the RDS parameter allow-list if required).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Migration identity: owns the schema and runs DDL through the migration image only.
CREATE ROLE dormfix_migrator LOGIN PASSWORD :'migrator_password';
-- Runtime identity: data access only, no DDL.
CREATE ROLE dormfix_app LOGIN PASSWORD :'app_password';

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO dormfix_migrator;
GRANT USAGE ON SCHEMA public TO dormfix_app;

-- Every table and sequence the migrator creates from now on is readable and writable by the
-- runtime identity, so a new migration needs no manual grant.
ALTER DEFAULT PRIVILEGES FOR ROLE dormfix_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO dormfix_app;
ALTER DEFAULT PRIVILEGES FOR ROLE dormfix_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO dormfix_app;

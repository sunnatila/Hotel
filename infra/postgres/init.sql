-- HotelOS database initialization
-- Executed automatically by the postgres image on first container start.
-- The POSTGRES_DB env var also creates the database; this script makes the
-- setup explicit and idempotent for non-Docker environments.

SELECT 'CREATE DATABASE hotelos'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hotelos')\gexec

-- Isolated database for the automated test suite, so tests never touch
-- production data.
SELECT 'CREATE DATABASE hotelos_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hotelos_test')\gexec

#!/bin/bash
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname "$POSTGRES_DB" <<'SQL'
\set app_password `cat /credentials/password`
CREATE EXTENSION IF NOT EXISTS vector;
CREATE ROLE copilot LOGIN PASSWORD :'app_password';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CREATE, USAGE ON SCHEMA public TO copilot;
SQL

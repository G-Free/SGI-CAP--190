#!/usr/bin/env bash
# Cria uma base de dados temporária, aplica as migrações e corre os testes de RLS.
# Requer PostgreSQL ≥ 15 acessível via variáveis PG* (PGHOST, PGUSER, PGPASSWORD…).
set -euo pipefail
cd "$(dirname "$0")/../.."

DB="sgi_cap190_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT

psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ migração $f"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
done
psql -v ON_ERROR_STOP=1 -q -t -A -d "$DB" -f supabase/tests/rls_test.sql 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  /  /p; /ERROR\|FALHOU\|passaram/p'

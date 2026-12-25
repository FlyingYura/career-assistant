#!/bin/bash
set -eu
# Keep the application password out of Compose, logs, and the source tree.
random_password() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
if [ ! -s /credentials/password ]; then
    if [ -f "$PGDATA/PG_VERSION" ]; then
        echo "Missing database credentials volume" >&2
        exit 1
    fi
    umask 077
    random_password > /credentials/password
    chown postgres:postgres /credentials/password
fi
export POSTGRES_PASSWORD="$(random_password)"
exec docker-entrypoint.sh postgres

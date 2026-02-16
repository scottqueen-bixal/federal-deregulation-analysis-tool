#!/bin/bash
set -e

echo "Starting Federal Deregulation Analysis Tool..."

ensure_node_modules() {
    local lock_file="/app/package-lock.json"
    local hash_file="/app/node_modules/.package-lock.sha256"

    if [ ! -f "$lock_file" ]; then
        echo "No package-lock.json found, installing dependencies with npm install..."
        npm install
        return
    fi

    local current_hash
    current_hash=$(sha256sum "$lock_file" | awk '{print $1}')
    local previous_hash=""

    if [ -f "$hash_file" ]; then
        previous_hash=$(cat "$hash_file")
    fi

    if [ ! -d "/app/node_modules" ] || [ -z "$(ls -A /app/node_modules 2>/dev/null)" ] || [ "$current_hash" != "$previous_hash" ]; then
        echo "Dependencies changed or missing. Running npm ci..."
        npm ci
        mkdir -p /app/node_modules
        echo "$current_hash" > "$hash_file"
    else
        echo "Dependencies are up to date."
    fi
}

wait_for_database_and_migrate() {
    local attempt=1
    local max_attempts=30

    echo "Running database migrations..."
    until npx prisma migrate deploy; do
        if [ "$attempt" -ge "$max_attempts" ]; then
            echo "Database is still unavailable after $max_attempts attempts. Exiting."
            return 1
        fi

        echo "Database not ready (attempt $attempt/$max_attempts). Retrying in 2s..."
        attempt=$((attempt + 1))
        sleep 2
    done
}

echo "Checking Node.js dependencies..."
ensure_node_modules

# Wait a moment for any final database setup
sleep 2

wait_for_database_and_migrate

echo "Generating Prisma client..."
npx prisma generate

# Only run ingestion if RUN_INGESTION is set to true
if [ "$RUN_INGESTION" = "true" ]; then
    echo "RUN_INGESTION is set to true - Starting data ingestion..."
    # npm run ingest -- --max-agencies=10
    npm run ingest:all
else
    echo "Skipping data ingestion (RUN_INGESTION not set to true)"
fi

echo "Starting Next.js development server..."
npm run dev

# Azure deployment — 2 Container Apps + managed data services

Target topology: **two containers only** (`frontend` nginx UI, `backend` Node
API) on Azure Container Apps, backed by two managed Azure services that are
_not_ containers: **Azure Database for PostgreSQL** (all shared data) and
**Azure Cache for Redis** (voice tickets, login rate limits, design cache).
Backend replicas are interchangeable: auth is stateless JWT, voice tickets
live in Redis, and file/DB state lives in Postgres.

## Local development (Postgres + Redis on the host via Compose)

```bash
docker compose -f docker-compose.local.yml up -d   # postgres:5432, redis:6379
cp backend/.env.example backend/.env               # defaults already point at localhost
cd backend && npm ci && npm run dev                # schema + seed run at boot
cd frontend && npm ci && npm run dev
```

Legacy SQLite data (`backend/data/project1.sqlite`) was migrated once with
`backend/scripts/migrate-sqlite-to-postgres.ts` (idempotent, preserves ids):

```bash
cd backend && npx tsx scripts/migrate-sqlite-to-postgres.ts   # uses DATABASE_URL
```

## Azure resources

Replace `<...>` placeholders. Starter sizing shown; scale the Container Apps
rule, not the architecture, when load grows.

```bash
RG=expert-signal-rg
LOCATION=<region>                       # e.g. centralindia
PG=expert-signal-pg-<unique>
REDIS=expert-signal-redis-<unique>
ACR=expertsignalacr<unique>
ENV=expert-signal-env
BACKEND=expert-signal-api
FRONTEND=expert-signal-ui

az group create -n $RG -l $LOCATION

# Managed PostgreSQL 16
az postgres flexible-server create -g $RG -n $PG -l $LOCATION \
  --admin-user expert_signal --admin-password '<strong-password>' \
  --sku-name Standard_B1ms --storage-size 32 --version 16 --tier Burstable \
  --public-access None
az postgres flexible-server db create -g $RG --server-name $PG -d expert_signal
# Container Apps egress is Azure-service traffic:
az postgres flexible-server firewall-rule create -g $RG --name $PG \
  --rule-name AllowAzureServices --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0

# Managed Redis (Basic C0 is enough for tickets/rate limits)
az redis create -g $RG -n $REDIS -l $LOCATION --sku Basic --vm-size C0 --enable-non-tls-port

# Container registry + Container Apps environment
az acr create -g $RG -n $ACR --sku Basic
az containerapp env create -g $RG -n $ENV -l $LOCATION
```

Backend connection string (Flexible Server over TLS):

```
postgres://expert_signal:<password>@<pg-host>.postgres.database.azure.com:5432/expert_signal?sslmode=require
```

Redis connection URL for ioredis (TLS port):

```
rediss://:<redis-primary-key>@<redis-host>.redis.cache.windows.net:6380
```

## Build and deploy the two containers

The backend must exist first so its FQDN can be baked into the frontend
build (`VITE_API_BASE_URL` is a build-time arg):

```bash
az acr build -r $ACR -t expert-signal-backend:latest ./backend

az containerapp create -g $RG -n $BACKEND --environment $ENV \
  --image $ACR.azurecr.io/expert-signal-backend:latest \
  --target-port 4000 --ingress external --transport auto \
  --min-replicas 1 --max-replicas 10 \
  --cpu 0.5 --memory 1Gi \
  --scale-rule-name http --scale-rule-type http --scale-rule-metadata concurrency=50 \
  --secrets jwt-secret='<32+ char random secret>' \
            database-url='postgres://...' \
            redis-url='rediss://...' \
            openrouter-key='<OPENROUTER_API_KEY>' \
            gemini-key='<GEMINI_API_KEY or empty>' \
            ado-pat='<ADO_PAT or your-org>' \
            graph-secret='<MS_GRAPH_CLIENT_SECRET or your-tenant-id>' \
  --env-vars NODE_ENV=production PORT=4000 DATABASE_SSL=true \
             CORS_ORIGIN=https://<frontend-fqdn-after-ui-exists> \
             DATABASE_URL=secretref:database-url \
             REDIS_URL=secretref:redis-url \
             JWT_SECRET=secretref:jwt-secret \
             OPENROUTER_API_KEY=secretref:openrouter-key \
             GEMINI_API_KEY=secretref:gemini-key \
             ADO_PAT=secretref:ado-pat \
             MS_GRAPH_CLIENT_SECRET=secretref:graph-secret \
             ADO_BASE_URL=https://dev.azure.com ADO_ORGANIZATION=... ADO_PROJECT=... \
             MS_GRAPH_TENANT_ID=... MS_GRAPH_CLIENT_ID=... TEAMS_ORGANIZER_USER_ID=...

BACKEND_FQDN=$(az containerapp show -g $RG -n $BACKEND \
  --query properties.configuration.ingress.fqdn -o tsv)

az acr build -r $ACR -t expert-signal-frontend:latest \
  --build-arg VITE_API_BASE_URL=https://$BACKEND_FQDN ./frontend

az containerapp create -g $RG -n $FRONTEND --environment $ENV \
  --image $ACR.azurecr.io/expert-signal-frontend:latest \
  --target-port 80 --ingress external --transport auto \
  --min-replicas 1 --max-replicas 3 \
  --cpu 0.25 --memory 0.5Gi \
  --scale-rule-name http --scale-rule-type http --scale-rule-metadata concurrency=100
```

Then set the backend `CORS_ORIGIN` to the frontend FQDN and update (new
revision rolls automatically):

```bash
FRONTEND_FQDN=$(az containerapp show -g $RG -n $FRONTEND \
  --query properties.configuration.ingress.fqdn -o tsv)
az containerapp update -g $RG -n $BACKEND --set-env-vars CORS_ORIGIN=https://$FRONTEND_FQDN
```

## Probes, scaling, operations

- **Health probes:** backend readiness/liveness `GET /health` on port 4000 —
  the endpoint checks Postgres _and_ Redis and returns 503 if either is down,
  so ACA stops routing to a broken replica. Frontend probe: `GET /healthz` 80.
- **Scaling:** HTTP-concurrency rules above. Typical load (typed forms) is
  latency-bound by OpenRouter/ADO calls, so start `min-replicas 1` and let
  concurrency scale it. Voice interviews pin one WebSocket per SME to a
  replica for the session; tickets in Redis mean the upgrade can land on any
  replica. Cap concurrent Gemini Live sessions by quota/cost — raise the
  typed fallback path first if voice saturates.
- **Shutdown:** ACA sends `SIGTERM` on scale-in/rollout; the backend drains
  HTTP, closes WebSockets, then releases Redis/Postgres pools.
- **Updates:** build `:v2` images, `az containerapp update --image ...` —
  traffic shifts to the new revision; roll back by pointing traffic back.
- **Secrets:** never put real values in git. Use the `--secrets` refs above
  today; move them to Key Vault + managed identity when you harden this.
- **Data migration to Azure:** from a machine allowed through the PG
  firewall, run the SQLite migration script once with the Azure
  `DATABASE_URL`, then delete/rotate the legacy SQLite file.

## Why no Kubernetes cluster / Redis container

The backend is stateless by construction (JWT auth, DB-backed sessions,
Redis-backed tickets), so Container Apps replicas are interchangeable —
cluster/ingress/session-affinity machinery buys nothing at this scale.
Redis and Postgres are managed Azure services; your container count stays
at exactly two.

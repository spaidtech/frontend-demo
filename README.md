# TaskFlow (`dockpilot-fullstack-demo`)

A production-style full-stack task management application (**TaskFlow**) designed to test independent multi-service deployments on **DockPilot**.

- **Frontend:** React 19, TypeScript, Vite, Modern CSS, served via Nginx Alpine with runtime `API_BASE_URL` injection
- **Backend:** Node.js, Express.js, TypeScript, `pg` connection pooling, Helmet, CORS, graceful shutdown
- **Database:** PostgreSQL (provisioned independently in DockPilot)
- **Containerization:** Separate multi-stage Dockerfiles for `frontend` and `backend` — **no Docker Compose dependency**

---

## 1. Project Architecture

TaskFlow is split into three independently deployable services that communicate over configured network endpoints and public HTTPS domains:

```
┌──────────────────────────────────────┐
│  Browser (User)                      │
└───────────┬──────────────┬───────────┘
            │ HTTPS        │ HTTPS (CORS)
            ▼              ▼
┌───────────────────┐  ┌───────────────────────────────┐
│  frontend         │  │  backend                      │
│  (Nginx Alpine)   │  │  (Node.js + Express)          │
│  Port 80          │  │  Port 4000                    │
│                   │  │                               │
│  Generates        │  │  - GET /api/health (no DB)    │
│  /env-config.js   │  │  - GET /api/health/ready      │
│  from API_BASE_URL│  │  - /api/tasks CRUD            │
└───────────────────┘  │  - GET /api/stats             │
                       └──────────────┬────────────────┘
                                      │ PostgreSQL TCP (DATABASE_URL)
                                      ▼
                       ┌───────────────────────────────┐
                       │  database                     │
                       │  (PostgreSQL via DockPilot)   │
                       │  Port 5432                    │
                       └───────────────────────────────┘
```

### Repository Layout

```text
fullstack-demo/
├── .gitignore
├── .gitattributes
├── README.md
├── backend/
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   ├── vitest.config.ts
│   ├── src/
│   │   ├── app.ts
│   │   ├── index.ts
│   │   ├── config/env.ts
│   │   ├── db/
│   │   │   ├── init.ts
│   │   │   ├── pool.ts
│   │   │   └── seed.ts
│   │   ├── middleware/errorHandler.ts
│   │   ├── repositories/taskRepository.ts
│   │   ├── routes/
│   │   │   ├── healthRoutes.ts
│   │   │   ├── statsRoutes.ts
│   │   │   └── taskRoutes.ts
│   │   ├── types/task.ts
│   │   └── validation/taskValidation.ts
│   └── tests/
│       ├── api.test.ts
│       ├── postgres.integration.test.ts
│       └── validation.test.ts
└── frontend/
    ├── .dockerignore
    ├── .env.example
    ├── Dockerfile
    ├── docker-entrypoint.sh
    ├── index.html
    ├── nginx.conf
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── public/env-config.js
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── api/client.ts
        ├── config/runtimeConfig.ts
        ├── types/task.ts
        ├── utils/formatDate.ts
        └── components/
            ├── DashboardOverview.tsx
            ├── DeleteConfirmModal.tsx
            ├── Sidebar.tsx
            ├── StatsCards.tsx
            ├── TaskFilters.tsx
            ├── TaskList.tsx
            └── TaskModal.tsx
```

---

## 2. Local Development Setup

### Prerequisites

- Node.js 20+ (tested with Node 22/24)
- PostgreSQL 13+ running locally or remotely

### Step 1: Start Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your local DATABASE_URL and CORS_ORIGIN=http://localhost:5173
npm install
npm run dev
```

The backend listens on `http://localhost:4000`, automatically creates the `tasks` table if it does not exist, and seeds 6 sample tasks if the table is empty.

### Step 2: Start Frontend

```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_BASE_URL=http://localhost:4000 in .env (or rely on default)
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 3. Environment Variables

### Backend (`backend/.env.example`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes (for DB routes) | — | PostgreSQL connection string (`postgresql://USER:PASSWORD@HOST:5432/DATABASE`) |
| `PORT` | No | `4000` | HTTP port the Express server listens on |
| `CORS_ORIGIN` | Yes (in prod) | `http://localhost:5173` (dev) | Allowed frontend origin(s), comma-separated (e.g., `https://fullstack.20.40.49.116.nip.io`) |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `DATABASE_SSL` | No | `false` | Set `true` or `no-verify` if managed Postgres requires TLS |
| `SEED_SAMPLE_DATA` | No | `true` | Inserts 6 sample tasks on first boot when `tasks` table is empty |

### Frontend (`frontend/.env.example`)

| Variable | Context | Default | Description |
| --- | --- | --- | --- |
| `API_BASE_URL` | Docker runtime | `""` | Injected at container startup into `/usr/share/nginx/html/env-config.js` |
| `VITE_API_BASE_URL` | Local Vite dev | `http://localhost:4000` | Fallback when running `npm run dev` outside Docker |

> **Security Note:** Never supply `DATABASE_URL` or any database credentials to the frontend container. The frontend only receives `API_BASE_URL`.

---

## 4. Database Initialization

Schema creation and initial seeding live in `backend/src/db/init.ts`:

- **Automatic on startup:** On boot, the backend calls `initializeDatabaseWithRetry()` (up to 5 attempts with 2s backoff).
  - Creates the `tasks` table (`id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `title`, `description`, `status`, `priority`, `created_at`, `updated_at`) and indexes (`idx_tasks_status`, `idx_tasks_priority`, `idx_tasks_created_at`).
  - Inserts 6 sample tasks inside a transaction **only if `COUNT(*) = 0`**, making restarts completely idempotent.
  - If PostgreSQL is temporarily unavailable at boot, the HTTP server still starts so `GET /api/health` returns `200 OK`, while `GET /api/health/ready` returns `503` and initializes the schema once PostgreSQL becomes reachable.
- **Manual initialization:**

```bash
cd backend
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE" npm run db:init
```

---

## 5. Docker Image Building

Build each service image independently from its own subdirectory:

### Build Backend Image

```bash
cd backend
docker build -t dockpilot-taskflow-backend:latest .
```

Backend Dockerfile highlights:
- Multi-stage build on `node:22-alpine`
- Stage 1 compiles TypeScript (`tsconfig.build.json`) into `dist/`
- Stage 2 installs production dependencies only (`npm ci --omit=dev`), runs as non-root `appuser`, exposes port `4000`, and defines a Docker `HEALTHCHECK` against `GET /api/health`

### Build Frontend Image

```bash
cd frontend
docker build -t dockpilot-taskflow-frontend:latest .
```

Frontend Dockerfile highlights:
- Multi-stage build (`node:22-alpine` builder -> `nginx:1.27-alpine` runtime)
- `/docker-entrypoint.sh` generates `/usr/share/nginx/html/env-config.js` from `API_BASE_URL` at container start without rebuilding the image
- `nginx.conf` disables caching on `/env-config.js`, serves `/healthz`, caches hashed assets, and falls back to `/index.html` for client routes
- Exposes port `80` and runs `nginx -g 'daemon off;'` in the foreground

---

## 6. Running Each Service Independently

You can run the containers independently without Docker Compose (e.g., against a separately provisioned PostgreSQL database):

### 1. Start PostgreSQL (example standalone container for local Docker testing)

```bash
docker run -d --name taskflow-db \
  -e POSTGRES_USER=taskflow \
  -e POSTGRES_PASSWORD=taskflow_dev_pass \
  -e POSTGRES_DB=taskflow \
  -p 5432:5432 \
  postgres:16-alpine
```

### 2. Start Backend Container

```bash
docker run -d --name taskflow-backend \
  -p 4000:4000 \
  -e NODE_ENV=production \
  -e PORT=4000 \
  -e DATABASE_URL="postgresql://taskflow:taskflow_dev_pass@host.docker.internal:5432/taskflow" \
  -e CORS_ORIGIN="http://localhost:8080" \
  dockpilot-taskflow-backend:latest
```

### 3. Start Frontend Container

```bash
docker run -d --name taskflow-frontend \
  -p 8080:80 \
  -e API_BASE_URL="http://localhost:4000" \
  dockpilot-taskflow-frontend:latest
```

Verify runtime config injection:

```bash
curl http://localhost:8080/env-config.js
```

---

## 7. DockPilot Deployment Configuration

Deploy the three services independently in DockPilot:

### Service 1: `database` (PostgreSQL)
- Provision PostgreSQL through DockPilot's database service manager.
- Copy the generated connection string (`DATABASE_URL`).

### Service 2: `backend`
- **Build context / root directory:** `backend`
- **Dockerfile:** `backend/Dockerfile`
- **Container Port:** `4000`
- **Healthcheck Path:** `/api/health` (or readiness check `/api/health/ready`)
- **Environment Variables:**
  - `DATABASE_URL=<connection string from DockPilot PostgreSQL>`
  - `PORT=4000`
  - `CORS_ORIGIN=https://fullstack.20.40.49.116.nip.io`
  - `NODE_ENV=production`
  - *(Optional)* `DATABASE_SSL=no-verify` if your PostgreSQL instance requires TLS with a self-signed certificate

### Service 3: `frontend`
- **Build context / root directory:** `frontend`
- **Dockerfile:** `frontend/Dockerfile`
- **Container Port:** `80`
- **Healthcheck Path:** `/healthz`
- **Environment Variables:**
  - `API_BASE_URL=https://api.20.40.49.116.nip.io`

> Notice that `frontend` does **not** need to be on the same internal Docker network as `backend` or `database`: the user's browser loads static files from `https://fullstack.20.40.49.116.nip.io` and sends API requests to `https://api.20.40.49.116.nip.io`.

---

## 8. Domain Configuration

Configure DockPilot reverse proxy / domain routing as follows:

| Service | Suggested Test Domain | Target Container Port |
| --- | --- | --- |
| `frontend` | `fullstack.20.40.49.116.nip.io` | `80` |
| `backend` | `api.20.40.49.116.nip.io` | `4000` |

Enable HTTPS / TLS termination on both domains in DockPilot so the frontend does not trigger mixed-content errors when calling the backend API.

---

## 9. CORS Configuration

The backend validates the `Origin` header against `CORS_ORIGIN`:

- Single origin: `CORS_ORIGIN=https://fullstack.20.40.49.116.nip.io`
- Multiple origins: `CORS_ORIGIN=https://fullstack.20.40.49.116.nip.io,http://localhost:5173`
- Trailing slashes are stripped automatically during comparison.
- Requests without an `Origin` header (such as `curl` or container health probes) are permitted.
- Disallowed browser origins receive HTTP `403 CORS_FORBIDDEN`.

---

## 10. How to Test All CRUD Operations (Post-Deployment)

Set your deployed backend URL:

```bash
API="https://api.20.40.49.116.nip.io"
```

### 1. Health & Readiness Checks

```bash
# Liveness (works even without DB)
curl -i "$API/api/health"

# Readiness (verifies PostgreSQL connectivity)
curl -i "$API/api/health/ready"
```

### 2. Verify Frontend Runtime Config

```bash
curl -s https://fullstack.20.40.49.116.nip.io/env-config.js
# Expected:
# window.__ENV__ = {
#   API_BASE_URL: "https://api.20.40.49.116.nip.io"
# };
```

### 3. Create a Task (`POST /api/tasks`)

```bash
curl -s -X POST "$API/api/tasks" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Verify DockPilot deployment",
    "description": "Test full CRUD lifecycle against PostgreSQL",
    "status": "pending",
    "priority": "high"
  }'
```

Save the returned UUID from `task.id`:

```bash
TASK_ID="<paste-returned-uuid>"
```

### 4. List, Filter, and Inspect Tasks (`GET /api/tasks`, `GET /api/tasks/:id`, `GET /api/stats`)

```bash
# List all tasks
curl -s "$API/api/tasks"

# Filter by status and search term
curl -s "$API/api/tasks?status=pending&search=DockPilot"

# Get task by ID
curl -s "$API/api/tasks/$TASK_ID"

# Get dashboard statistics
curl -s "$API/api/stats"
```

### 5. Update a Task (`PUT /api/tasks/:id`)

```bash
curl -s -X PUT "$API/api/tasks/$TASK_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "completed",
    "description": "Verified successfully on DockPilot"
  }'
```

### 6. Invalid Input Validation Check

```bash
curl -i -X POST "$API/api/tasks" \
  -H "Content-Type: application/json" \
  -d '{"title": "   "}'
# Expected: HTTP/1.1 400 Bad Request
```

### 7. Delete a Task (`DELETE /api/tasks/:id`)

```bash
curl -i -X DELETE "$API/api/tasks/$TASK_ID"
```

### 8. Automated Backend Tests

```bash
cd backend
npm test

# Optional: run live PostgreSQL integration test
TEST_DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE" npm test
```

---

## 11. Troubleshooting Common Deployment Errors

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Frontend loads but API calls fail with CORS error | `CORS_ORIGIN` on backend does not match frontend URL | Set `CORS_ORIGIN=https://fullstack.20.40.49.116.nip.io` (exact scheme + host, no path) and restart backend |
| Frontend sends requests to `http://localhost:4000` in production | `API_BASE_URL` env var was not set on frontend container | Set `API_BASE_URL=https://api.20.40.49.116.nip.io` on the frontend service and restart container |
| Browser shows stale `API_BASE_URL` after container restart | Browser or upstream CDN cached `/env-config.js` | Hard-refresh (`Ctrl+Shift+R`); `nginx.conf` already sets `Cache-Control: no-store` on `/env-config.js` |
| `/api/health` is `200` but `/api/health/ready` returns `503` | `DATABASE_URL` is wrong, Postgres is unreachable, or SSL is required | Verify `DATABASE_URL`, ensure backend can reach Postgres host/port, and try `DATABASE_SSL=no-verify` if Postgres requires TLS |
| Mixed content blocked by browser | Frontend served over `https://` calling `http://` API | Ensure `API_BASE_URL` uses `https://` and TLS is enabled on the backend domain |
| `400 VALIDATION_ERROR` on `GET /api/tasks/:id` | Non-UUID passed as task ID | Task IDs are UUIDs; pass the full UUID returned by `GET /api/tasks` or `POST /api/tasks` |

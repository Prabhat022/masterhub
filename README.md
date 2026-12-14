# MasterHub

[![CI](https://github.com/Prabhat022/masterhub/actions/workflows/ci.yml/badge.svg)](https://github.com/Prabhat022/masterhub/actions/workflows/ci.yml)

A mini master-data platform for Products and Vendors, with a Draft → Submitted → Approved / Rejected approval workflow, a full audit trail, Excel import and large streamed exports. **All data is fake.**

> Screenshot / GIF: _add in Phase 6 (sign in as each demo user, create → submit → reject → fix → approve)._

## Live demo

_Coming in Phase 6._

| Role     | Email                  | Password    |
| -------- | ---------------------- | ----------- |
| Analyst  | analyst@example.com    | `Demo@1234` |
| Reviewer | reviewer@example.com   | `Demo@1234` |
| Admin    | admin@example.com      | `Demo@1234` |

(Demo users are created by the seed script; the password comes from `SEED_DEMO_PASSWORD`.)

## Features

- **Roles**: Analyst (creates and edits drafts), Reviewer (approves or rejects), Admin (manages users).
- **Records**: Products and Vendors with a status flow `DRAFT → SUBMITTED → APPROVED | REJECTED`.
- **Audit trail**: every change records who, when, and the before/after values.
- **Grid**: AG Grid with server-side pagination, sorting, filtering and column visibility.
- **Bulk import**: upload Excel, check every row, see errors by row number, then import all rows or none.
- **Large export**: 200k rows streamed with ExcelJS to a file in ~17 s, with live progress and a download link.
- **Notifications**: reviewers on submit, analysts on approve / reject.

See [docs/ROADMAP.md](docs/ROADMAP.md) for what is built so far.

## Tech stack

| Layer    | Tech                                                        |
| -------- | ----------------------------------------------------------- |
| Frontend | Angular 22 (standalone, signals, zoneless), RxJS, reactive forms, AG Grid Community, Vitest |
| Backend  | Node.js 24, Express 5, mysql2 (plain SQL), jsonwebtoken, bcryptjs, Jest + Supertest |
| Data     | MySQL 8, Redis (optional, export locks)                      |
| Quality  | ESLint (backend and angular-eslint), Jest, Vitest, Playwright, coverage floors |
| Tooling  | Docker Compose, GitHub Actions                               |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Angular + AG Grid] -- REST + JWT --> API[Express API]
  API -- mysql2 --> DB[(MySQL)]
  API -- export locks --> R[(Redis)]
  API -- writes .xlsx --> F[/Export files/]
  B -- download link --> API
```

## Key design decisions

1. **Roles are enforced on the server, and routes are protected by default.**
   In `src/app.js` only `/health` and `/auth/login` are mounted before `requireAuth`; every router added after it needs a valid token, so a new endpoint cannot be left open by mistake. `requireRole(...)` then checks the role. There is no implicit role hierarchy: Admin manages users but cannot approve records (separation of duties). The frontend hides buttons, but the API is the source of truth.
2. **The audit trail is written in the same transaction as the change.**
   Every create, edit, submit, approve and reject runs in one `db.withTransaction`: it row-locks the record (`SELECT ... FOR UPDATE`), checks the move is allowed, updates the status, and inserts the `audit_logs` row and the notifications. Either all of it is saved or none of it, so a change can never exist without its audit entry. Edits store only the fields that changed (`{"unitPrice": 10} -> {"unitPrice": 11.5}`), so the history reads like a diff.
3. **All workflow rules live in one table.**
   `src/modules/workflow/workflow.rules.js` lists, for each action, which statuses it is allowed from and where it leads. Services call `assertTransition(action, status)` and get the next status or a 409 with a clear message. Changing the workflow means changing one table, and the rules have their own unit tests.

   ```mermaid
   stateDiagram-v2
     [*] --> DRAFT: create
     DRAFT --> DRAFT: edit
     DRAFT --> SUBMITTED: submit
     SUBMITTED --> APPROVED: approve
     SUBMITTED --> REJECTED: reject (reason required)
     REJECTED --> DRAFT: edit
     APPROVED --> DRAFT: edit (needs approval again)
   ```
4. **Optimistic locking with a `version` column.**
   Every change bumps `version`. An edit must send back the version it loaded; if someone else saved in between, the API answers 409 instead of silently overwriting their work.
5. **One generic record engine for every master entity.**
   Products and vendors are short definition files (`product.entity.js`, `vendor.entity.js`) listing fields, validation, sortable and filterable columns. The list/create/edit/submit routes, the grid query builder and the approvals join are all generated from those definitions. Adding a new master entity is one definition and one migration.
6. **Grid queries are whitelisted.**
   `?sort=`, filters and `?search=` only accept fields declared in the definition and every value is a `?` parameter, so nothing from the URL reaches SQL as text. Paging always has an `id` tie-breaker, so rows never repeat or vanish between pages.
7. **Exports run on the server and are downloaded by link.**
   `POST /exports/products` takes the grid's current search, filters and sort, creates an `export_jobs` row and answers 202 at once. In the background, rows are streamed from MySQL (`db.stream`) straight into ExcelJS's streaming writer, so memory stays flat: 200k products take about 17 s and give a 17 MB file. The job row records progress every 5,000 rows; the client polls `GET /exports/:id` and shows "Exporting 45%".
   - **One export per user at a time**, with a Redis lock (`SET NX EX`, released by a compare-and-delete script). Without Redis it falls back to an in-memory lock, which is fine for one API process. A lock left by a job that already ended is detected and freed.
   - **The download is a plain link** with a 5-minute signed token for that one file, so the browser's own download manager handles it. The token is signed with a separate key, so it can never be used as a login token, and the other way round.
   - **Housekeeping**: files are deleted after `EXPORT_KEEP_HOURS` (their links then answer 410), and jobs that were running when the API stopped are marked failed on start-up.
8. **Plain SQL, no ORM, with numbered migrations.**
   Queries are hand-written and parameterized (`?` placeholders), so what runs on MySQL is exactly what you read. Schema changes are numbered `.sql` files in `db/migrations`; a small runner (`npm run migrate`) applies the new ones and records them in `schema_migrations`, so every environment is reproducible. Every connection sets `time_zone = '+00:00'`, so timestamps are stored and read in UTC whatever the MySQL server's own time zone is; the browser shows them in local time.
9. **Login does not leak which emails exist.**
   An unknown email and a wrong password return the same error, and a dummy bcrypt compare runs for unknown emails so response time is similar.
10. **The frontend mirrors the record engine.**
    `features/products/products.config.ts` lists each field once: label, input type, validation, grid column. The generic grid (`shared/records/record-list-page`) and form (`shared/records/record-form-page`) read that config, so Products and Vendors share every screen, and the form's limits match the API's. The API still validates everything; when it rejects a field, the message is shown under that field.
11. **The grid asks the server for one page at a time.**
    AG Grid Community has no server-side row model, so the grid uses the infinite row model with pagination: each block request becomes `GET /products?limit&offset&sort&filters` (`shared/records/grid-query.ts`). Sorting, filtering and search all run in MySQL, so the grid stays fast at 200k rows. Column choices are saved per user in `localStorage`.
12. **Auth on the client is a convenience, not a guard rail.**
    A functional interceptor adds the bearer token only to calls to our own API (never to other hosts) and, on a 401, signs out and sends the user to login with a return URL. Route guards and hidden buttons only keep the UI tidy: a reviewer who calls `POST /products` directly still gets 403 from the API.
13. **Conflicts are shown, not overwritten.**
    The form sends the `version` it loaded. If someone else saved first, the API answers 409 and the form offers "Load the latest version" instead of losing either person's work.
14. **Imports are checked first, then saved all or nothing.**
    The file is sent as the raw request body (no multipart library) and read with ExcelJS. Headers are matched by label or field name in any order, so an export file can be imported again. Every row goes through the same validation as `POST /products`, plus "SKU appears twice in the file" and "SKU already exists", and the report lists each problem by Excel row number. The import itself refuses (422) if any row has a problem; otherwise all rows and their `IMPORT` audit entries are saved in one transaction with multi-row INSERTs of 500.

### How it is tested

| Layer | Tool | What it covers | Count |
| ----- | ---- | -------------- | ----- |
| API | Jest + Supertest, database mocked | every route: roles, validation, workflow rules, SQL sent, transactions, audit rows, import and export | 101 tests |
| Frontend logic | Vitest | grid query building, form rules, audit text, auth interceptor and guards, export polling, API clients, dialog | 56 tests |
| Whole app | Playwright, real browser + API + MySQL | sign-in and roles, the full approval flow with two users at once, edit conflicts, import, export | 9 tests |

- **Coverage floors** fail the build if coverage drops: backend 85% statements / 70% branches (now ~89% / 78%), frontend logic 85% / 75% (now ~96% / 92%). Frontend pages and layout are left to the Playwright tests instead of being unit-tested twice.
- **CI** (`.github/workflows/ci.yml`) runs lint, tests with coverage and the build for both packages, then the Playwright tests against a fresh MySQL service with the schema migrated and demo users seeded.
- **Same checks locally**: `npm run check` in the root folder runs everything CI runs except the browser tests. `.githooks/pre-push` runs it before every push once switched on with `git config core.hooksPath .githooks`.

## Run locally

Requirements: Docker Desktop (or Node 24 + MySQL 8 if you run the API outside Docker).

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

- API: http://localhost:3000/api (health check: `GET /api/health`)
- App: run the frontend with `npm start` (see below); it proxies `/api` to the API
- MySQL: `localhost:3307` (user `masterhub` / `masterhub`)

The API container runs migrations and seeds the demo users on start.

### Without Docker

```bash
cd backend
npm install
cp .env.example .env        # point DB_* at your MySQL
npm run migrate
npm run seed
npm run dev                 # API on http://localhost:3000
```

Optional: add 200,000 fake products to try the grid and exports at scale (about 20 seconds):

```bash
npm run seed:products               # GEN-0000001 ... GEN-0200000
npm run seed:products -- --remove   # take them out again
```

Then, in a second terminal:

```bash
cd frontend
npm install
npm start                   # app on http://localhost:4200
```

Open http://localhost:4200 and click one of the demo accounts. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by the execution policy.

### Try it

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"analyst@example.com","password":"Demo@1234"}'

curl http://localhost:3000/api/auth/me -H "Authorization: Bearer <accessToken>"
```

## Run tests

Everything except the browser tests, from the root folder (no database needed):

```bash
npm run check     # backend: lint + tests with coverage; frontend: lint + tests with coverage + build
```

Or one package at a time:

```bash
cd backend
npm test          # API tests (Supertest, database mocked); npm run test:cov adds coverage
npm run lint

cd ../frontend
npm run test:ci   # unit tests with coverage (Vitest)
npm run lint
npm run build
```

Browser tests (Playwright). They need the database migrated and seeded; a running API and app are reused, otherwise Playwright starts them:

```bash
cd e2e
npm install
npx playwright install chromium   # once, downloads the test browser
npm test                          # npm run test:headed to watch it click through
```

Each run creates its own records with unique codes (`E2E-…`, `IMP-…`, `EXP-…`), so it can run against your everyday local database.

## API

All routes are under the `/api` prefix and need a bearer token except `/health` and `/auth/login`.

| Area          | Endpoints | Who |
| ------------- | --------- | --- |
| Auth          | `POST /auth/login`, `GET /auth/me` | anyone / signed in |
| Users         | `GET /users`, `POST /users`, `PATCH /users/:id` | Admin |
| Products      | `GET /products`, `GET /products/:id` | signed in |
|               | `POST /products`, `PATCH /products/:id`, `POST /products/:id/submit` | Analyst |
| Vendors       | same as products under `/vendors` | |
| Approvals     | `GET /approvals`, `GET /approvals/:id` | signed in |
|               | `POST /approvals/:id/approve`, `POST /approvals/:id/reject` | Reviewer |
| Audit         | `GET /audit?entity=product&id=5` | signed in |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | signed in (own only) |
| Import        | `GET /imports/products/template` | signed in |
|               | `POST /imports/products/check` (dry run), `POST /imports/products` | Analyst |
| Export        | `POST /exports/products`, `GET /exports/:id` | signed in (own jobs only) |
|               | `GET /exports/:id/file?token=...` | signed download link |

**Grid query parameters** (`GET /products`, `GET /vendors`):

| Param | Example | Meaning |
| ----- | ------- | ------- |
| `limit`, `offset` | `limit=50&offset=100` | paging, `limit` max 200 |
| `sort` | `sort=-updatedAt,name` | comma list, `-` = descending |
| exact filters | `status=DRAFT,REJECTED`, `uom=EA`, `country=IN` | one or more values |
| text filters | `name=bolt`, `sku=BOLT` | contains |
| `search` | `search=bolt` | code or name contains |

Response: `{ rows, total, limit, offset }`.

**Editing** needs the `version` you loaded: `PATCH /products/5` with `{"unitPrice": 13, "version": 2}`.
**Rejecting** needs a reason: `POST /approvals/3/reject` with `{"comment": "Price is wrong"}`.
**Approvals list**: `?status=PENDING|APPROVED|REJECTED|ALL`, `?entityType=PRODUCT`, `?mine=true`.
**Importing** sends the `.xlsx` file as the body with `Content-Type: application/octet-stream` (max 10 MB, 5,000 rows).
**Exporting** takes the grid params as `{"filters": {"search": "bolt", "status": "APPROVED", "sort": "-unitPrice"}}`.
Vendors use the same routes: `/imports/vendors`, `/exports/vendors`.

## What I'd improve next

- Rate-limit `POST /auth/login` (`express-rate-limit`).
- Refresh tokens with rotation instead of a single 8-hour access token.
- Move exports to a real queue (BullMQ on Redis) with retries, so a separate worker does the heavy lifting.
- Upsert on import (update existing codes too), and a downloadable error report for large files.
- Keep the approved version live while a change to it waits for approval (today an edit moves the record back to DRAFT).
- Push notifications over WebSockets or SSE instead of the client polling `GET /notifications`.
- Integration tests against a real MySQL in CI (Testcontainers), on top of the mocked API tests.
- Run the Playwright tests in more browsers (Firefox, WebKit) and at a phone width.

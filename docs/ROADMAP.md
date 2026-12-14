# Roadmap

A workable pace is one phase every 3–4 days.

## Phase 1 — Backend and auth ✅ (this scaffold)

- [x] Express 5 app, config, body validation, error handler, `/api` prefix
- [x] SQL migration + runner: `users`, `products`, `vendors`, `approval_requests`, `audit_logs`, `notifications`, `export_jobs`
- [x] JWT login (`POST /auth/login`, `GET /auth/me`)
- [x] `requireAuth` on every route after the public ones, `requireRole(...)` per router
- [x] Admin user management (`GET/POST/PATCH /users`)
- [x] Demo user seed script
- [x] Docker Compose (MySQL, Redis, API)
- [x] API tests (Supertest) for login, roles and user management

## Phase 2 — Products and workflow ✅

- [x] Product + Vendor definitions on one generic record engine (list, get, create, edit)
- [x] Server-side paging / sort / filter / search with whitelisted fields
- [x] `POST /products/:id/submit`, approve, reject (status rules in one table)
- [x] Optimistic locking with `version`
- [x] Audit log row written in the same transaction as each change, `GET /audit`
- [x] Notifications on submit / approve / reject, read / read-all
- [x] Tests: workflow rules, list query builder, products, approvals, notifications, audit

## Phase 3 — Frontend ✅

- [x] Angular app: login with demo accounts, auth interceptor, route and role guards
- [x] Products and Vendors grid (AG Grid infinite row model: server-side paging, sort, filter, search, column picker)
- [x] Create / edit forms (reactive forms, same limits as the API, server field errors, 409 conflict handling)
- [x] Approvals screen (pending / approved / rejected, approve or reject with a reason)
- [x] History timeline per record from the audit log, notification bell
- [x] Unit tests (Vitest) for the grid query, form rules, audit text, interceptor and guards

## Phase 4 — Import and export ✅

- [x] Excel import: template, dry-run check with errors by row number, all-or-nothing import with audit entries
- [x] Streamed ExcelJS export job with progress, signed download link, Redis lock (memory fallback), file clean-up
- [x] Script to seed 200k+ fake products (`npm run seed:products`)
- [x] Import / export screens in the frontend; tests for the lock, export jobs, runner, writer and import rules

## Phase 5 — Quality ✅

- [x] Unit tests for workflow rules and every API route (101), frontend logic tests (56)
- [x] Playwright end-to-end tests (9): roles, full approval flow with two users, edit conflict, import, export
- [x] CI: lint, tests with coverage floors and build for backend and frontend, then e2e against a MySQL service
- [x] Lint for the frontend (angular-eslint, including template accessibility rules)
- [x] One-command local check (`npm run check`) and a pre-push hook (`.githooks/pre-push`)

## Phase 6 — Deploy and polish

- [ ] Frontend on Netlify or Vercel, API on a free host (e.g. Render)
- [ ] Seeded demo users, README screenshots / GIF

# MasterHub frontend

Angular 22 (standalone components, signals, zoneless), AG Grid Community, Vitest.

```bash
npm install
npm start            # http://localhost:4200, /api is proxied to http://localhost:3000
npm run test:ci      # unit tests once (npm test watches)
npm run build        # production build in dist/
```

The API must be running (see the main README). On Windows PowerShell, use `npm.cmd` if `npm` is blocked by the execution policy.

## Layout

```
src/app/
  core/        auth (service, interceptor, guards), API clients, models, toasts, shell layout, notification bell
  shared/      status badge, formatting, decision dialog
    records/   the generic grid + form used by every master entity
  features/
    products/  products.config.ts: fields, labels, validation, grid columns
    vendors/   vendors.config.ts
    approvals/ reviewer queue
    audit-log/ history timeline
    auth/      login page
```

Adding an entity on the frontend is one config file and one routes file, the same way the API needs one definition file.

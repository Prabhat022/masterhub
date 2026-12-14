# MasterHub end-to-end tests

Playwright drives a real browser against the real Angular app, the real API and a real MySQL
database. See "Run tests" in the main README for setup.

| File | What it checks |
| ---- | -------------- |
| `tests/auth.spec.ts` | wrong password, deep link kept through login, sign out, what each role can see |
| `tests/workflow.spec.ts` | draft → submitted → rejected → fixed → approved with an analyst and a reviewer at once; a stale edit is refused |
| `tests/import-export.spec.ts` | import shows problems by row and saves nothing, then imports the fixed file; export downloads exactly the grid's rows |

Fields are found by their accessible names (`getByRole`), the way a screen reader would, so the
tests also catch unlabeled inputs.

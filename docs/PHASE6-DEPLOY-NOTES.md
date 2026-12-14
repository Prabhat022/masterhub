# Phase 6: deploy options (notes for later)

Phase 6 = put MasterHub online so anyone can try it from a link, and polish the README
(live demo link, screenshots / GIF). Nothing here is set up yet. Prices are rough
estimates; check each provider's current pricing before signing up.

## Option A (pick this first): free, easiest

| Part     | Service                         | Cost | What to do                                            |
| -------- | ------------------------------- | ---- | ----------------------------------------------------- |
| Frontend | Netlify or Vercel               | $0   | Connect the repo, folder `frontend`, deploy            |
| API      | Render (free web service)       | $0   | Connect the repo, folder `backend`, add the env vars   |
| MySQL    | Aiven or TiDB Cloud (free tier) | $0   | Create DB, run `npm run migrate` and `npm run seed` once |

- No Redis needed: the export lock falls back to memory.
- Free API sleeps after ~15 min idle: first visit takes 30–60 s. Say so in the README.
- Export files are lost on restart: fine, exports are temporary anyway.
- About 30–60 minutes of clicking and copying settings.

## Option B: AWS (has $100 credit)

| Setup                                        | Cost / month | $100 lasts | Notes                                      |
| -------------------------------------------- | ------------ | ---------- | ------------------------------------------ |
| One Lightsail server (1 GB), Docker Compose  | ~$7          | ~1 year    | Simplest AWS option, fixed price            |
| One EC2 t4g.micro / t3.micro                 | ~$8–10       | ~10 months | More "standard AWS", more settings          |
| S3 + CloudFront (frontend) + Lightsail (API + MySQL) | ~$7–8 | ~1 year  | Good middle ground, real AWS names for the CV |
| S3/CloudFront + RDS MySQL + App Runner       | ~$25–45      | 2–4 months | Most "managed", burns credit fastest        |

Safety checklist before using AWS:

- Set an AWS Budgets alert first (email at $5 and $20).
- Check when the free plan ends and which services it allows.
- Avoid NAT Gateway, load balancers, RDS Multi-AZ, big instances.
- Public IPv4 addresses are billed, even unused Elastic IPs.
- Turn on MFA, use an IAM user, not root.
- Delete everything when done, or billing continues after the credit.

## Option C: Kubernetes (for the CV)

- **EKS (AWS managed Kubernetes): skip.** ~$73/month for the control plane alone,
  ~$100–120/month with nodes and a load balancer: the credit is gone in under a month.
- **k3s on one 2 GB Lightsail/EC2 server**: ~$12/month, real Kubernetes, live demo.
- **kind / minikube on the laptop**: free, no live link, reviewers can run it themselves.

What a `k8s/` folder would hold:

- Docker images: API, and frontend (production Angular build served by nginx)
- Deployments: `api` (2 replicas), `frontend`
- StatefulSet + volume: `mysql`
- Job: `migrate` (runs once per deploy)
- Services, Ingress (Traefik comes with k3s), ConfigMaps, Secrets (the values from `.env`)
- Readiness/liveness probes on `/api/health`, resource limits
- A small Redis pod, so the export lock is shared between the 2 API pods
- Optional: Kustomize or Helm for local vs server settings

Suggested combo: `k8s/` files tested locally with kind (free) + live demo on Option A (free)
or one Lightsail server (~$7/month).

## Code changes Phase 6 needs (any option)

- Production API URL in `frontend/src/environments/environment.ts` (today `/api` via the dev proxy)
- `CORS_ORIGIN` = the frontend's address; a new long random `JWT_SECRET`
- Deploy config files (e.g. `render.yaml`, `netlify.toml`, or nginx + compose for a server)
- A smaller demo seed (e.g. 5,000 products, not 200k) to fit free limits
- A demo reset script, since visitors change the data
- README: live demo link, "first load may take a minute", screenshots / GIF of
  grid, approvals, import report, export progress
- A step-by-step deploy guide

Accounts and sign-ups are done by the project owner; the code side can be prepared in advance.

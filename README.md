# HamzaMirza — Project Progress Dashboards

This repository hosts **live progress dashboards for all of HamzaMirza's projects**, deployed on **Cloudflare Pages** with server-side **Cloudflare Pages Functions** owner-only token authentication.

## Projects

| Project | Dashboard Path | Description |
| :--- | :--- | :--- |
| **Infrastructure-as-AI (IaAI)** | [`/iaas/`](./iaas/) | Autonomous DevOps / SRE / Native Go IaC SaaS — tracks overall roadmap progress, total/completed/remaining feature counts, and per-repo completeness (**UI**, **Brain**, **CLI**, **Maintainer**) across Phases 0–8. |

## Security & Authentication
- Every route in this repository is protected server-side at the Cloudflare Edge by [`functions/_middleware.js`](./functions/_middleware.js).
- Authentication uses a secret `DASHBOARD_AUTH_TOKEN` environment variable (never committed to Git), constant-time token verification, and an HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Strict` session cookie.
- **Fail-Closed:** If `DASHBOARD_AUTH_TOKEN` is not configured in Cloudflare Pages, the middleware returns `503 Service Unavailable` rather than exposing any dashboard.

## Deploy on Cloudflare Pages (Dashboard)
1. Open the **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select **`HamzaMirza/Dashboard`**, set:
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `.`
3. Go to **Settings** → **Variables and Secrets** → add a **Secret** named:
   - `DASHBOARD_AUTH_TOKEN` = `<your generated token>`
4. Trigger a deployment (or push to `main`) and open your `*.pages.dev` URL (or `/iaas/`).

## Adding a New Project Dashboard
1. Create a new folder `<project-slug>/` with `index.html` and `data.js`.
2. Add a project card in root [`index.html`](./index.html) and a row in this `README.md`.
3. `functions/_middleware.js` automatically protects the new folder with the same owner-only authentication.

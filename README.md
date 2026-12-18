# HamzaMirza — Project Progress Dashboards

This repository hosts **live progress dashboards and interactive mind maps for all of HamzaMirza's projects**, deployed as a **Cloudflare Worker with Static Assets** (`wrangler.toml` + `src/worker.js`) featuring server-side owner-only token authentication.

## Projects

| Project | Paths | Description |
| :--- | :--- | :--- |
| **Infrastructure-as-AI (IaAI)** | [`/iaas/`](./public/iaas/index.html) · [`/iaas/mindmap.html`](./public/iaas/mindmap.html) | Autonomous DevOps / SRE / Native Go IaC SaaS — tracks overall roadmap progress, total/completed/remaining feature counts, per-repo completeness (**UI**, **Brain**, **CLI**, **Maintainer**), and an interactive **Complete Mind Map** (Phases 0–8 + 4-Repo System Map) driven by a single [`public/iaas/data.js`](./public/iaas/data.js) file. |

## Security & Authentication
- Every route and static asset in `public/` is protected server-side at the Cloudflare Edge by [`src/worker.js`](./src/worker.js) (`run_worker_first = true`).
- Authentication uses a secret `DASHBOARD_AUTH_TOKEN` environment variable (never committed to Git), constant-time token verification, and an HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Strict` session cookie (`hm_dash_session`).
- **Fail-Closed:** If `DASHBOARD_AUTH_TOKEN` is not configured in Cloudflare Workers, the Worker returns `503 Service Unavailable` rather than exposing any dashboard publicly.

## Deploy & Configure Secret on Cloudflare Workers
1. Connect **`HamzaMirza/Dashboard`** in **Cloudflare Dashboard → Workers & Pages → `dashboard`** (uses [`wrangler.toml`](./wrangler.toml) with `name = "dashboard"`, `main = "src/worker.js"`, and `[assets] directory = "./public"`).
2. Configure the required authentication secret (required once so the Worker leaves fail-closed `503` mode):
   - **Via Cloudflare Dashboard UI:** Open **Workers & Pages → `dashboard` → Settings → Variables and Secrets → Add** → choose **Type: `Secret`**, **Variable name:** `DASHBOARD_AUTH_TOKEN`, **Value:** `<your 64-char token>` → **Save and Deploy**.
   - **Or via Wrangler CLI:**
     ```bash
     npx wrangler secret put DASHBOARD_AUTH_TOKEN
     ```
3. Open `https://dashboard.<your-subdomain>.workers.dev` (or `/iaas/` and `/iaas/mindmap.html`) and sign in with your access token.

## Adding a New Project Dashboard
1. Create a new folder `public/<project-slug>/` with `index.html` and `data.js`.
2. Add a project card in [`public/index.html`](./public/index.html) and a row in this `README.md`.
3. [`src/worker.js`](./src/worker.js) automatically protects all routes under `public/` with the same owner-only authentication.

# API Harbor — 60-to-90 Second Interactive Demo Guide

This script guides evaluators and reviewers through a complete end-to-end evaluation of API Harbor in under 90 seconds.

---

## Prerequisites
- Dev server running at `http://localhost:3000` (`npm run dev`)
- Local PGlite database migrated (`npm run db:migrate`)

---

## Timestamped Walkthrough (90 Seconds)

### [0:00 - 0:15] Registration & Cryptographic Verification
1. Open browser to `http://localhost:3000/signup`.
2. Notice the bespoke editorial aesthetic (Dark void `#030407` with Electric Cobalt accents).
3. Fill in:
   - Email: `evaluator@harbor.dev`
   - Password: `Password123!`
4. Click **Create Account**.
5. You are redirected to `/verify-email`.
6. Inspect the **Live Captured Mail Inbox** at the bottom of the screen. Notice the captured verification email dispatched by the system.
7. Click **Quick Fill: [CODE]** and click **Verify & Enter Harbor**.
8. Session cookie is established and you land on the Workspace Dispatch screen.

---

### [0:15 - 0:35] Workspace Initialization & Synthetic Demo Seeding
1. On `/`, view the **Workspace Dispatch** console.
2. Click **"Seed Synthetic Demo Workspace"** (or create an empty workspace with the Acid Lime CTA).
3. The system automatically provisions:
   - Staging environment with base URLs and variable mappings.
   - AES-256-GCM encrypted secrets (`DEMO_AUTH_TOKEN`, `SUPABASE_ANON_KEY`).
   - Core API collection with Petstore contract requests and assertions.
4. You are redirected to `/workspaces/:workspaceId`.
5. Notice the pinned top disclosure:
   `[🧪 SYNTHETIC DEMO WORKSPACE: Sample mock APIs, assertions, and contracts. No live production metric is represented.]`

---

### [0:35 - 0:55] Request Berth & Variable Interpolation
1. In the **Manifest (Pane 1)**, select **"GET /pets (List pets)"**.
2. In the **Berth (Pane 2)**, observe:
   - Method badge: `GET` (Cobalt Blue).
   - URL: `{{baseUrl}}/api/v1/pets?limit=10`.
   - Environment selector: `Staging (Synthetic)` active.
3. Switch to the **Auth** tab:
   - Notice Bearer token referencing `{{secret:DEMO_AUTH_TOKEN}}`.
4. Switch to the **Assertions** tab:
   - Notice configured assertions: `status eq 200`, `header content-type exists`, `$.data.length gte 1`.
5. Click **"Execute Request"** (Acid Lime button).

---

### [0:55 - 1:15] Logbook, Schema Validation & Redacted Evidence
1. Inspect the **Logbook (Pane 3)**:
   - Status badge: `200 OK` (Acid Lime).
   - Real-time latency sparkline history chart with p50, p95, and p99 percentiles.
   - Assertions checklist: all assertions marked passed with execution timings.
2. View **Evidence & Security Audit**:
   - Notice the `Authorization` header is replaced with `•••[redacted]`.
   - Sensitive query params and secrets are masked.
   - Raw secrets never leak to the UI bundle or persistent logs.

---

### [1:15 - 1:30] OpenAPI Export & MailHog v2 Inspection
1. In the top navbar, click **"Export OpenAPI"**.
2. View the generated OpenAPI 3.1 YAML contract containing all paths, parameters, schemas, and security schemes.
3. Open a terminal to test the MailHog v2 API compatibility:
   ```bash
   curl -s http://localhost:3000/api/v2/messages | jq '.total'
   ```
   *Expected Output:* Number of intercepted emails (including auth OTPs and system alerts).
4. Run the automated verification suite:
   ```bash
   npm run verify
   ```
   *Expected Output:* All 13 test files passed, 41/41 tests green, 0 ESLint errors, 0 bundle leaks.

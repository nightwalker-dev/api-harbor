# ⚓ API Harbor

**Category:** Developer Tools · **Project:** 10/378  
An API workbench for organizing collections, validating contracts, testing environments, and reviewing request history.

---

## Features

- **Three-Pane Dock Workbench:**
  - **Manifest:** Hierarchical collection explorer, OpenAPI import/export, environment picker, secure secrets manager.
  - **Berth:** Full request designer with dynamic parameters, headers, JSON/text body editor, authentication references (`{{secret:NAME}}`), automated assertions, and JSON Schema contract validation.
  - **Logbook:** Response viewer with syntax formatting, latency percentiles (`p50`, `p95`, `max`), error class breakdown, and sparkline latency timeline.
- **Secure Auth References & AES-256-GCM:**
  - Workspace secrets are stored encrypted using authenticated AES-256-GCM with workspace-bound AAD.
  - Plaintext secret values are write-only from the client and never leave the server.
- **Redacted Request Evidence:**
  - Every execution permanently records request and response evidence with all secrets, tokens, and sensitive headers masked as `•••[redacted]`.
- **Outbound SSRF Guard:**
  - Socket-connect-level DNS hook preventing access to private IPv4/IPv6 networks, cloud metadata services (`169.254.169.254`), and loopback addresses.
- **OpenAPI 3.0 & 3.1 Interoperability:**
  - Import and export collections as standard OpenAPI YAML or JSON specifications.
- **Neon Primary Persistence & In-Memory PGlite:**
  - Drizzle ORM schema with migration generation. Local development and testing run against isolated PGlite databases with zero cloud dependencies required.
- **Synthetic Demo Workspace:**
  - Single-click provisioning of sample endpoints, assertions, and contracts clearly labelled as a synthetic demo.

---

## Design System

- **Background:** `#030407`
- **Primary:** `#A5A79B`
- **Secondary (Actions / Pass):** `#D4FF24`
- **Accent (Focus / Active):** `#1558C9`
- **Highlight (Notices):** `#E8D2B5`

---

## Quickstart

### 1. Environment Setup

```bash
npm run setup
```

This creates `.env.local` with a freshly generated 256-bit `SECRETS_KEY` and sets `PGLITE_DIR=.data/pglite`. To connect your Neon database, set `DATABASE_URL` in `.env.local`.

### 2. Run Database Migrations

```bash
npm run db:migrate
```

### 3. Start Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to create an account or seed a Synthetic Demo Workspace.

---

## Verification & Quality Assurance

Run the comprehensive verification pipeline:

```bash
npm run verify
```

This runs in sequence:
1. `npm run lint` — ESLint strict checks
2. `npm run typecheck` — TypeScript strict type checks (`tsc --noEmit`)
3. `npm test` — Vitest unit and PGlite integration tests (access boundaries & primary journey)
4. `npm run build` — Next.js App Router production build with Turbopack
5. `npm run check:bundle` — Automated scan ensuring zero secret leaks in client chunks

---

## Security Architecture

Refer to [docs/SECURITY.md](docs/SECURITY.md) for detailed threat modeling, SSRF guard implementation, and cryptographic guarantees.
Refer to [docs/LIMITATIONS.md](docs/LIMITATIONS.md) for system bounds and supported spec subsets.
Refer to [docs/RELEASE_SWEEP.md](docs/RELEASE_SWEEP.md) for full release verification evidence.

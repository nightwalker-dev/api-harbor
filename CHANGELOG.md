# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-11-02

### Added
- **Workbench UI (3-Pane Harbor Layout):**
  - **Manifest Dock:** Hierarchical workspace request collections, environment variables, encrypted secret metadata, members management, and OpenAPI 3.0/3.1 import/export.
  - **Berth Editor:** HTTP method switcher, path parameter, query string, header, JSON/raw body editor, auth configuration, response schema validation, and contract assertion editor.
  - **Logbook:** Detailed response headers, body viewer, assertion results, latency sparkline history, and redacted evidence.
- **Security & Secret Vault:**
  - AES-256-GCM authenticated encryption for workspace secrets with workspace UUID bound as Additional Authenticated Data (AAD).
  - Outbound SSRF guard hooking Node's `dns.lookup` at socket connect time, blocking RFC 1918 private subnets, cloud metadata (`169.254.169.254`), and loopback addresses.
  - Sensitive header stripping and body redaction (`•••[redacted]`) for persisted run evidence.
  - AST-based client bundle scanner (`scripts/check-client-bundle.mjs`) ensuring zero secret or `server-only` module leaks.
- **Authentication & Email Verification:**
  - Cryptographic 6-digit numerical OTP generator (`randomInt(100000, 999999)`).
  - SHA-256 OTP hashing at rest with 10-minute expiration and 5-attempt brute-force lockout.
  - Strict server-side verification: session cookies are only issued after cryptographic verification of the OTP token.
- **Local Mail Capture & MailHog / Inbucket Compatibility:**
  - Embedded mail capture engine in `src/server/mail/capture.ts`.
  - Standard MailHog v2 REST endpoints: `GET /api/v2/messages`, `DELETE /api/v2/messages`.
  - In-app interactive Mail Viewer with real-time polling and 1-click "Quick Fill" button.
- **Dual-Engine Persistence & Cloud Supabase Integration:**
  - Drizzle ORM backing Neon Serverless Postgres in production and in-process PGlite for local development and unit/integration tests.
  - Cloud Supabase integration with granular Row-Level Security (RLS) policies and security invoker verification.
- **Reproducible Performance Benchmark Suite:**
  - Automated benchmark suite measuring AES-256-GCM, interpolation, Ajv schema validation, assertions, and database transactions (`npm run bench`).

### Changed
- Replaced all prototype emoji icons with high-precision bespoke SVG icons (`src/app/components/icons.tsx`).
- Bypassed rate limiting in local development mode (`127.0.0.1` / `localhost`) to prevent developer lockout.
- Elevated design system to bespoke editorial palette: `#030407` (Harbor Void), `#A5A79B` (Technical Slate), `#D4FF24` (Acid Lime), and `#1558C9` (Electric Cobalt).

### Fixed
- Fixed authentication bypass where session cookies were issued prematurely prior to OTP verification.
- Fixed PGlite multi-statement query failure in prepared statements by breaking statements into dedicated executions.
- Fixed Drizzle ORM camelCase vs SQL snake_case property mismatch in mail inbox rendering.

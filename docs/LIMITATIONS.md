# API Harbor — Known Limitations & System Boundaries

This document details current operational limits, intentional tradeoffs, and supported subsets in API Harbor v0.1.0.

---

## 1. Supported Specifications & Protocol Limits

- **HTTP Protocols:** Outbound runner supports HTTP/1.1 and HTTPS. HTTP/2 and gRPC are not supported in this release.
- **Request Payloads:** Maximum request body size is capped at 256 KB. Response capture in evidence is capped at 64 KB.
- **OpenAPI Compatibility:**
  - Supports OpenAPI 3.0.x and 3.1.x specifications formatted as valid YAML or JSON.
  - Up to 200 operations per import to ensure predictable ingestion latency.
  - Resolves internal local references (`#/components/schemas/...`). Remote external `$ref` URIs are rejected for security.
- **JSON Schema:** Validates draft-07 and 2019-09 subsets using Ajv. Complex custom meta-schemas exceeding 64 KB are rejected.

---

## 2. Persistence & Environments

- **Database Support:** Primary persistence targets Neon PostgreSQL serverless. Local development and test environments utilize an in-process PGlite database at `.data/pglite`. Production runtime refuses to boot without a valid Neon `DATABASE_URL`.
- **SSRF in Development:** The `ALLOW_PRIVATE_TARGETS=true` setting enables testing APIs running on localhost. This flag is strictly ignored when `NODE_ENV=production`.
- **Email Delivery:** Direct invite emails are not sent in v0.1. Collaborators must create an account first before an owner can grant workspace membership.

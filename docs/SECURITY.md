# API Harbor — Security Architecture & Invariants

This document outlines the security architecture, threat model, and defense-in-depth controls implemented in API Harbor.

---

## 1. Core Security Invariants

1. **Server-Side Authorization on Every Request:**
   Every API endpoint and repository query validates workspace membership and RBAC role (`owner`, `editor`, `viewer`) via `src/server/authz.ts`. Non-members receive `404 Not Found` to prevent workspace enumeration.

2. **Secret Values Never Leave the Server:**
   - Secrets are encrypted at rest using **AES-256-GCM** with a 256-bit key (`SECRETS_KEY`).
   - The ciphertext format is `v1.<iv>.<tag>.<ciphertext>` (base64url-encoded).
   - The `workspaceId` is bound as **Additional Authenticated Data (AAD)**; ciphertext cannot be transplanted across workspaces.
   - APIs list secret names and timestamps only. Plaintext values are never returned to clients or bundle assets.
   - Outbound requests reference secrets via `{{secret:NAME}}`. Values are injected solely in memory right before socket dispatch.

3. **Immutable Redacted Evidence:**
   - All persisted run results store redacted representations of requests and responses.
   - Exact secret values and known sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`, etc.) are stripped and replaced with `•••[redacted]`.
   - Body sizes stored in evidence are capped at 64 KB to mitigate database inflation.

4. **Outbound SSRF Guard:**
   - The test runner hooks into Node's `dns.lookup` at socket connect time (`src/server/runner/ssrf.ts`).
   - Blocks private (RFC 1918), loopback (`127.0.0.0/8`, `::1`), link-local, cloud metadata (`169.254.169.254`), and IPv4-mapped IPv6 reserved ranges.
   - Enforces a 10-second timeout, 2 MB max response size, and disallows redirect following to blocked addresses.

5. **CSRF & Origin Verification:**
   - All state-modifying requests (`POST`, `PATCH`, `DELETE`) verify `Origin` and `Host` headers in `src/server/http/handler.ts`.
   - Cross-site requests without matching origin are rejected with `403 BAD_ORIGIN`.

6. **Rate Limiting:**
   - PostgreSQL-persisted fixed-window token bucket limiter (`src/server/rate-limit.ts`).
   - Applied to signups (5/hour), logins (10/15min), test runs (60/min), and OpenAPI imports (10/min).

7. **Row-Level Security (RLS) & Multi-Tenancy:**
   - All tables (`workspaces`, `memberships`, `collections`, `requests`, `environments`, `secrets`, `test_runs`, `run_results`, `rate_limits`, `users`, `sessions`, `email_verifications`, `email_inbox`) have strict PostgreSQL Row-Level Security (RLS) enabled.
   - Enforces workspace isolation policies via `is_workspace_member(workspace_id)` with `SECURITY INVOKER` protection, verified with Supabase Security Advisors (0 un-policied tables).

8. **Industrial Mail Verification & 2FA:**
   - 6-digit cryptographic OTP generation (`randomInt(100000, 999999)`).
   - Codes are stored strictly as SHA-256 hashes (`code_hash`), never in cleartext.
   - Expire after 10 minutes; rate-limited to at most 1 dispatch per 30 seconds per email.
   - Brute-force lockout after 5 incorrect attempts.
   - In-app mail capture (`email_inbox`) provides instant verification in development and an auditable delivery log.

---

## 2. Cryptographic Controls

- **Passwords:** Hashed with `scrypt` (N=16384, r=8, p=1, keylen=64) with unique 16-byte random salts. Verification runs constant-time `timingSafeEqual`. Failed lookups execute dummy hash verification to eliminate timing oracle vulnerabilities.
- **Sessions:** Session IDs are 256-bit random tokens, hashed via SHA-256 before storage in the database. Cookies are configured with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production.
- **Secret Encryption:** Handled via Node standard `crypto.createCipheriv` using authenticated encryption (`aes-256-gcm`).
- **OTP Verification Hashes:** SHA-256 cryptographic digest protects one-time passcodes at rest.

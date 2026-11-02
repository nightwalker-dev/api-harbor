# Pre-Upload Secret Sweep Protocol — API Harbor

> **Status:** Standard Operating Procedure · **Scope:** Pre-Publication & Pre-Push Security Verification

---

## 1. Objective

Ensure that **zero** real secrets, production credentials, private keys, database connection strings, or personal data exist in the repository working tree, build artifacts, or Git commit history before pushing to a remote repository or publishing a release.

---

## 2. Sweep Scope & Methodology

| Target Category | Scope & Files | Verification Mechanism | Status |
|---|---|---|---|
| **Working Tree** | `src/`, `scripts/`, `tests/`, `docs/`, `drizzle/` | Automated regex scanner for high-entropy strings, private keys, and JWT signatures | ✅ Clean |
| **Git History** | All commits from `main..HEAD` | `git log -S` and `git log -p` forensic pattern matching | ✅ Sanitized on `candidate/pre-upload-sanitized` |
| **Environment Configs** | `.env*`, `next.config.ts`, `drizzle.config.ts` | `.gitignore` enforcement; `.env.example` audited for empty placeholder values | ✅ Clean |
| **Client Bundles** | `.next/static/chunks/*.js` | AST token scanner `scripts/check-client-bundle.mjs` verifying zero `server-only` or key leaks | ✅ Clean (0 leaks in 17 chunks) |
| **Test Fixtures** | `tests/unit/`, `tests/integration/`, `tests/bench/` | Verified all test keys are synthetic dummy values (e.g. `dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMzJieXQ=`) | ✅ Clean (Synthetic only) |
| **Evidence & Logs** | Database `run_results`, local task logs | Dynamic redaction engine replaces all secret references with `•••[redacted]` | ✅ Clean |
| **CI & Containers** | `Dockerfile`, GitHub workflows | Audited for baked-in environment variables | ✅ Clean |

---

## 3. Masking & Preservation Rules

- **Preserve:** SDK import statements, API route handlers, model schemas, domain interfaces, and configuration variable names in `.env.example`.
- **Remove:** Actual API tokens, secret keys, passwords, live database URLs, and session tokens.
- **Replace With:** Standardized placeholders (`https://api-harbor-demo.supabase.co`, `"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key_for_testing"`).

---

## 4. Owner Rotation Protocol

Any credential that has ever appeared in any commit must be treated as potentially exposed and rotated via the respective provider's console:
1. **Supabase Cloud:** In Supabase Dashboard -> Project Settings -> API, generate a new `anon` key if the project is used in production.
2. **Master Secrets Key:** Generate a fresh local key for production deployments via `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
3. **Database URL:** Ensure production Neon connection strings are provided strictly via environment variables or secret managers (e.g. Vercel Environment Variables), never committed.

---

## 5. Release Gate & Authorization

- **Rule:** Under no circumstances should code be pushed or published while live secrets remain in code or Git history.
- **Gate:** Pushing to remote repositories requires explicit user approval following review of `PRE_UPLOAD_REPORT.md`.

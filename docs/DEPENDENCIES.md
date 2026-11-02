# Dependencies

Verified against the npm registry on 2026-11-02 (version, license, source repository).
Pins are exact unless noted. Deviations from `latest` are explained.

| Package | Version | License | Source | Purpose |
|---|---|---|---|---|
| next | 16.4.4 | MIT | github.com/vercel/next.js | App framework (App Router, route handlers) |
| react / react-dom | 19.3.1 | MIT | github.com/react/react | UI |
| @neondatabase/serverless | 1.2.0 | MIT | github.com/neondatabase/serverless | Neon Postgres driver (primary persistence) |
| drizzle-orm | 0.45.4 | Apache-2.0 | github.com/drizzle-team/drizzle-orm | Typed SQL / data access |
| @electric-sql/pglite | 0.5.14 | Apache-2.0 | github.com/electric-sql/pglite | In-process Postgres for local dev + integration tests only (refused in production) |
| zod | 4.6.7 | MIT | github.com/colinhacks/zod | Input / env validation |
| ajv | 8.20.0 | MIT | github.com/ajv-validator/ajv | JSON Schema response validation |
| ajv-formats | 3.0.1 | MIT | github.com/ajv-validator/ajv-formats | JSON Schema formats (stable, last release 2024) |
| yaml | 2.9.1 | ISC | github.com/eemeli/yaml | OpenAPI YAML import/export |
| server-only | 0.0.1 | MIT | React/Next official marker package | Build-time guard against importing server modules in client code |
| typescript (dev) | 5.9.3 | Apache-2.0 | github.com/microsoft/TypeScript | **Pinned to 5.x**: `latest` is 7.0.2 (native compiler); typescript-eslint 8 (via eslint-config-next) targets 5.x |
| eslint (dev) | ^9 | MIT | github.com/eslint/eslint | **Pinned to 9.x** for typescript-eslint 8 compatibility (latest is 10.x) |
| eslint-config-next (dev) | 16.4.4 | MIT | github.com/vercel/next.js | Lint rules incl. jsx-a11y |
| drizzle-kit (dev) | 0.31.11 | MIT | github.com/drizzle-team/drizzle-orm | SQL migration generation |
| vitest (dev) | 5.1.0 | MIT | github.com/vitest-dev/vitest | Unit + integration tests |
| @playwright/test (dev) | 1.64.1 | Apache-2.0 | github.com/microsoft/playwright | Browser E2E tests |
| @axe-core/playwright (dev) | 4.14.0 | MPL-2.0 | github.com/dequelabs/axe-core-npm | Accessibility checks in E2E (dev-only; MPL is file-level copyleft, not shipped) |
| prettier (dev) | 3.9.10 | MIT | github.com/prettier/prettier | Formatting |
| tsx (dev) | 4.23.15 | MIT | github.com/privatenumber/tsx | Run TS scripts (migrate/setup) |
| @types/node, @types/react, @types/react-dom (dev) | ^22 / 19.3.0 / 19.3.0 | MIT | DefinitelyTyped | Types |

Deliberately **not** used: third-party auth libraries (sessions are implemented with
`node:crypto` scrypt + hashed tokens), HTTP client libraries (runner uses `node:http(s)`
so the SSRF guard can hook DNS resolution at connect time).

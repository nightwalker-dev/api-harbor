import { describe, it, expect } from "vitest";
import { interpolate, newTracker, findReferences } from "@/domain/interpolate";

describe("domain / interpolate", () => {
  it("interpolates environment variables", () => {
    const tracker = newTracker();
    const result = interpolate("{{baseUrl}}/users/{{userId}}", {
      vars: { baseUrl: "https://api.harbor.dev", userId: "42" },
      secrets: {},
    }, tracker);

    expect(result).toBe("https://api.harbor.dev/users/42");
    expect(tracker.missing.size).toBe(0);
  });

  it("interpolates secret references securely and tracks used secret values", () => {
    const tracker = newTracker();
    const result = interpolate("Bearer {{secret:API_TOKEN}}", {
      vars: {},
      secrets: { API_TOKEN: "super-secret-token-xyz" },
    }, tracker);

    expect(result).toBe("Bearer super-secret-token-xyz");
    expect(tracker.usedSecretValues.has("super-secret-token-xyz")).toBe(true);
    expect(tracker.missing.size).toBe(0);
  });

  it("reports missing variables and secrets in tracker", () => {
    const tracker = newTracker();
    const result = interpolate("{{missingVar}} with {{secret:MISSING_SEC}}", {
      vars: {},
      secrets: {},
    }, tracker);

    expect(result).toBe("{{missingVar}} with {{secret:MISSING_SEC}}");
    expect(tracker.missing.has("missingVar")).toBe(true);
    expect(tracker.missing.has("secret:MISSING_SEC")).toBe(true);
  });

  it("does not recursively evaluate interpolated content (prevents secret smuggling)", () => {
    const tracker = newTracker();
    const result = interpolate("{{host}}/test", {
      vars: { host: "{{secret:STOLEN}}" },
      secrets: { STOLEN: "leaked-secret" },
    }, tracker);

    expect(result).toBe("{{secret:STOLEN}}/test");
    expect(tracker.usedSecretValues.has("leaked-secret")).toBe(false);
  });

  it("finds all variable and secret references in a string", () => {
    const refs = findReferences("{{baseUrl}}/v1/{{path}}?token={{secret:AUTH_KEY}}&x={{secret:AUTH_KEY}}");
    expect(refs.vars).toEqual(["baseUrl", "path"]);
    expect(refs.secrets).toEqual(["AUTH_KEY"]);
  });
});

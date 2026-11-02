import { describe, it, expect } from "vitest";
import { redactText, redactHeaders, redactUrl, truncate, REDACTED } from "@/domain/redact";

describe("domain / redact", () => {
  it("redacts exact secret values anywhere in text", () => {
    const secrets = ["super-secret-jwt-123", "api-key-999"];
    const text = "Request to https://api.io with auth super-secret-jwt-123 and key api-key-999";
    const result = redactText(text, secrets);

    expect(result).toBe(`Request to https://api.io with auth ${REDACTED} and key ${REDACTED}`);
    expect(result).not.toContain("super-secret-jwt-123");
    expect(result).not.toContain("api-key-999");
  });

  it("redacts standard sensitive headers unconditionally", () => {
    const headers: [string, string][] = [
      ["Authorization", "Bearer custom-token"],
      ["Cookie", "session=abcd"],
      ["Set-Cookie", "session=abcd; Path=/"],
      ["Content-Type", "application/json"],
      ["X-Custom", "safe-value"],
    ];
    const redacted = redactHeaders(headers, []);

    expect(redacted).toEqual([
      ["Authorization", REDACTED],
      ["Cookie", REDACTED],
      ["Set-Cookie", REDACTED],
      ["Content-Type", "application/json"],
      ["X-Custom", "safe-value"],
    ]);
  });

  it("redacts secrets inside arbitrary non-sensitive headers", () => {
    const headers: [string, string][] = [
      ["X-Trace-Auth", "user-secret-value-abc in trace"],
    ];
    const redacted = redactHeaders(headers, ["user-secret-value-abc"]);
    expect(redacted).toEqual([
      ["X-Trace-Auth", `•••[redacted] in trace`],
    ]);
  });

  it("redacts sensitive query params in URLs", () => {
    const url = "https://api.service.com/webhook?token=xyz123&client_secret=secret789&page=2";
    const redacted = redactUrl(url, []);
    expect(redacted).toContain("token=redacted");
    expect(redacted).toContain("client_secret=redacted");
    expect(redacted).toContain("page=2");
  });

  it("truncates evidence body when exceeding maximum allowed bytes", () => {
    const text = "A".repeat(100);
    const result = truncate(text, 50);
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBe(50);

    const normal = truncate("short text", 50);
    expect(normal.truncated).toBe(false);
    expect(normal.text).toBe("short text");
  });
});

import { describe, it, expect } from "vitest";
import { compileSchema } from "@/domain/schema";

describe("domain / schema", () => {
  it("compiles valid JSON schemas and validates compliant payload", () => {
    const schema = {
      type: "object",
      properties: {
        id: { type: "string" },
        count: { type: "number" },
      },
      required: ["id", "count"],
    };

    const compiled = compileSchema(schema);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const validResult = compiled.validate({ id: "item-1", count: 10 });
    expect(validResult.valid).toBe(true);
    expect(validResult.errors).toEqual([]);

    const invalidResult = compiled.validate({ id: "item-1", count: "ten" });
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.errors.length).toBeGreaterThan(0);
  });

  it("gracefully catches syntax errors or invalid schema definitions", () => {
    const badSchema = {
      type: "not-a-real-json-type",
    };
    const compiled = compileSchema(badSchema);
    expect(compiled.ok).toBe(false);
  });
});

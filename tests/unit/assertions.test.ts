import { describe, it, expect } from "vitest";
import { evaluateAssertions, getJsonPath } from "@/domain/assertions";
import type { Assertion } from "@/domain/model";

describe("domain / assertions", () => {
  it("evaluates status assertions accurately", () => {
    const assertions: Assertion[] = [
      { type: "status", op: "eq", value: 200 },
      { type: "status", op: "neq", value: 404 },
      { type: "status", op: "lt", value: 300 },
      { type: "status", op: "gte", value: 200 },
    ];
    const results = evaluateAssertions(assertions, {
      status: 200,
      headers: {},
      bodyText: "{}",
      durationMs: 120,
    });

    expect(results.every((r) => r.passed)).toBe(true);
  });

  it("evaluates latency assertions", () => {
    const assertions: Assertion[] = [
      { type: "latency", op: "lt", value: 500 },
    ];
    const pass = evaluateAssertions(assertions, {
      status: 200,
      headers: {},
      bodyText: "",
      durationMs: 350,
    });
    expect(pass[0]?.passed).toBe(true);

    const fail = evaluateAssertions(assertions, {
      status: 200,
      headers: {},
      bodyText: "",
      durationMs: 650,
    });
    expect(fail[0]?.passed).toBe(false);
  });

  it("evaluates jsonPath queries across complex JSON objects", () => {
    const data = {
      store: {
        books: [
          { title: "Moby Dick", price: 12 },
          { title: "Clean Code", price: 35 },
        ],
      },
    };

    expect(getJsonPath(data, "$.store.books[0].title")).toEqual({ found: true, value: "Moby Dick" });
    expect(getJsonPath(data, "$.store.books[1].price")).toEqual({ found: true, value: 35 });
    expect(getJsonPath(data, "$.nonexistent.field")).toEqual({ found: false, value: undefined });

    const assertions: Assertion[] = [
      { type: "jsonPath", path: "$.store.books[0].title", op: "eq", value: "Moby Dick" },
      { type: "jsonPath", path: "$.store.books[1].price", op: "exists" },
      { type: "jsonPath", path: "$.store.books[1].price", op: "type", value: "number" },
    ];

    const results = evaluateAssertions(assertions, {
      status: 200,
      headers: {},
      bodyText: JSON.stringify(data),
      durationMs: 50,
    });

    expect(results.every((r) => r.passed)).toBe(true);
  });
});

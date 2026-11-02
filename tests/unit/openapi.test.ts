import { describe, it, expect } from "vitest";
import { importOpenApi, exportOpenApi } from "@/domain/openapi";

describe("domain / openapi", () => {
  const sampleYaml = `
openapi: 3.0.3
info:
  title: Users Service
  version: 1.0.0
servers:
  - url: https://api.users.example.com
paths:
  /users:
    get:
      summary: List all users
      responses:
        '200':
          description: A list of users
          content:
            application/json:
              schema:
                type: array
                items:
                  type: object
                  properties:
                    id:
                      type: string
                    name:
                      type: string
  /users/{id}:
    get:
      summary: Get user by ID
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: User detail
`;

  it("imports valid OpenAPI YAML documents into collections and requests", () => {
    const collection = importOpenApi(sampleYaml);

    expect(collection.name).toBe("Users Service");
    expect(collection.baseUrl).toBe("https://api.users.example.com");
    expect(collection.requests.length).toBe(2);

    const listReq = collection.requests.find((r) => r.name === "List all users");
    expect(listReq).toBeDefined();
    expect(listReq?.method).toBe("GET");
    expect(listReq?.url).toBe("{{baseUrl}}/users");
    expect(listReq?.responseSchema).toBeDefined();

    const getReq = collection.requests.find((r) => r.name === "Get user by ID");
    expect(getReq).toBeDefined();
    expect(getReq?.url).toBe("{{baseUrl}}/users/{{id}}");
  });

  it("exports collections and requests back to OpenAPI 3.1 YAML", () => {
    const collection = { name: "Billing API", description: "Invoices and subscriptions" };
    const requests = [
      {
        name: "Create Invoice",
        method: "POST",
        url: "{{baseUrl}}/invoices",
        headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
        query: [],
        body: { mode: "json", content: JSON.stringify({ amount: 5000 }) },
        auth: { type: "bearer" as const, secretRef: "BILLING_KEY" },
        assertions: [{ type: "status" as const, op: "eq" as const, value: 201 }],
        responseSchema: {
          type: "object",
          properties: { id: { type: "string" } },
        },
      },
    ];

    const yamlOutput = exportOpenApi(collection, requests, {
      baseUrl: "https://billing.harbor.dev",
      format: "yaml",
    });

    expect(yamlOutput).toContain("openapi: 3.1.0");
    expect(yamlOutput).toContain("title: Billing API");
    expect(yamlOutput).toContain("url: https://billing.harbor.dev");
    expect(yamlOutput).toContain("/invoices:");
    expect(yamlOutput).toContain("BILLING_KEY");
  });
});

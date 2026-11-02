import Ajv, { type ErrorObject } from "ajv";
import addFormats from "ajv-formats";

export type SchemaCompileResult =
  | { ok: true; validate: (data: unknown) => { valid: boolean; errors: string[] } }
  | { ok: false; error: string };

function formatErrors(errors: ErrorObject[] | null | undefined): string[] {
  return (errors ?? []).slice(0, 20).map((e) => `${e.instancePath || "(root)"} ${e.message ?? "is invalid"}`);
}

/**
 * Compile a JSON Schema (draft-07 / 2019 subset, as used by OpenAPI 3.x).
 * Schemas are authored by workspace editors; size is capped by the input contract.
 */
export function compileSchema(schema: unknown): SchemaCompileResult {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) {
    return { ok: false, error: "Schema must be a JSON object" };
  }
  try {
    const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: true, loopRequired: 200, loopEnum: 200 });
    addFormats(ajv);
    // OpenAPI's `example`/`nullable` etc. are tolerated (strict: false).
    const { $schema: _ignored, ...rest } = schema as Record<string, unknown>;
    void _ignored;
    const fn = ajv.compile(rest);
    return {
      ok: true,
      validate: (data) => {
        const valid = fn(data) as boolean;
        return { valid, errors: valid ? [] : formatErrors(fn.errors) };
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Invalid schema" };
  }
}

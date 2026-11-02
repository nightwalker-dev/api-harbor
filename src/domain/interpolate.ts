/**
 * Template interpolation. `{{name}}` resolves environment variables,
 * `{{secret:NAME}}` resolves workspace secrets. Single pass, no recursion,
 * so a variable value can never smuggle in a secret reference.
 */
const TOKEN_RE = /\{\{\s*(secret:)?([A-Za-z_][A-Za-z0-9_.-]{0,63})\s*\}\}/g;

export interface InterpolationContext {
  vars: Record<string, string>;
  secrets: Record<string, string>;
}

export interface InterpolationTracker {
  usedSecretValues: Set<string>;
  missing: Set<string>;
}

export function newTracker(): InterpolationTracker {
  return { usedSecretValues: new Set(), missing: new Set() };
}

export function interpolate(input: string, ctx: InterpolationContext, tracker: InterpolationTracker): string {
  return input.replace(TOKEN_RE, (match, secretPrefix: string | undefined, name: string) => {
    if (secretPrefix) {
      const value = Object.hasOwn(ctx.secrets, name) ? ctx.secrets[name] : undefined;
      if (value === undefined) {
        tracker.missing.add(`secret:${name}`);
        return match;
      }
      tracker.usedSecretValues.add(value);
      return value;
    }
    const value = Object.hasOwn(ctx.vars, name) ? ctx.vars[name] : undefined;
    if (value === undefined) {
      tracker.missing.add(name);
      return match;
    }
    return value;
  });
}

export interface TemplateRefs {
  vars: string[];
  secrets: string[];
}

export function findReferences(input: string): TemplateRefs {
  const vars = new Set<string>();
  const secrets = new Set<string>();
  for (const m of input.matchAll(TOKEN_RE)) {
    if (m[1]) secrets.add(m[2]!);
    else vars.add(m[2]!);
  }
  return { vars: [...vars], secrets: [...secrets] };
}

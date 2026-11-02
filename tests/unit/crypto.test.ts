import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptSecret, decryptSecret } from "@/server/crypto";

describe("server / crypto / secret encryption", () => {
  const testKey = randomBytes(32);
  const workspaceIdA = "11111111-1111-1111-1111-111111111111";
  const workspaceIdB = "22222222-2222-2222-2222-222222222222";

  it("encrypts and decrypts secret plaintext with workspace authentication tag", () => {
    const secret = "production-super-secret-stripe-token";
    const encrypted = encryptSecret(secret, workspaceIdA, testKey);

    expect(encrypted).not.toContain(secret);
    expect(encrypted.startsWith("v1.")).toBe(true);

    const decrypted = decryptSecret(encrypted, workspaceIdA, testKey);
    expect(decrypted).toBe(secret);
  });

  it("fails decryption if workspaceId is tampered (cross-workspace ciphertext transplant prevention)", () => {
    const secret = "confidential-token";
    const encrypted = encryptSecret(secret, workspaceIdA, testKey);

    // Attempting to decrypt the ciphertext in Workspace B must fail authentication tag check
    expect(() => {
      decryptSecret(encrypted, workspaceIdB, testKey);
    }).toThrow();
  });
});

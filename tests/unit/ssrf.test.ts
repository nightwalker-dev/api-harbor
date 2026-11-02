import { describe, it, expect } from "vitest";
import { isBlockedAddress } from "@/server/runner/ssrf";

describe("server / runner / ssrf guard", () => {
  it("blocks private IPv4 addresses (RFC 1918)", () => {
    expect(isBlockedAddress("10.0.0.1")).toBe(true);
    expect(isBlockedAddress("10.255.255.255")).toBe(true);
    expect(isBlockedAddress("172.16.0.1")).toBe(true);
    expect(isBlockedAddress("172.31.255.255")).toBe(true);
    expect(isBlockedAddress("192.168.1.1")).toBe(true);
  });

  it("blocks loopback addresses (127.0.0.0/8 and ::1)", () => {
    expect(isBlockedAddress("127.0.0.1")).toBe(true);
    expect(isBlockedAddress("127.128.0.1")).toBe(true);
    expect(isBlockedAddress("::1")).toBe(true);
  });

  it("blocks cloud instance metadata service (169.254.169.254)", () => {
    expect(isBlockedAddress("169.254.169.254")).toBe(true);
    expect(isBlockedAddress("169.254.1.1")).toBe(true);
  });

  it("blocks IPv4-mapped IPv6 loopback and private addresses", () => {
    expect(isBlockedAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedAddress("::ffff:169.254.169.254")).toBe(true);
    expect(isBlockedAddress("::ffff:192.168.0.1")).toBe(true);
  });

  it("allows public internet IP addresses", () => {
    expect(isBlockedAddress("8.8.8.8")).toBe(false);
    expect(isBlockedAddress("1.1.1.1")).toBe(false);
    expect(isBlockedAddress("142.250.190.46")).toBe(false);
  });
});

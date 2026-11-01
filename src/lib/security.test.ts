import { describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { issueToken, verifyToken, timingSafeEqual, validChatMessage, UUID_PATTERN } from "../../supabase/functions/_shared/security";
import { encryptSession, decryptSession } from "../../supabase/functions/_shared/session-crypto";
import { adminCors, authenticatedAdmin, adminLogin } from "../../supabase/functions/_shared/admin-auth";
const secret = "test-only-signing-secret-not-a-production-credential";
vi.stubGlobal("crypto", webcrypto);
vi.stubGlobal("Deno", { env: { get: (name: string) => ({ ADMIN_PASSWORD: "test-only-password", ADMIN_SESSION_SECRET: secret, SUPABASE_SERVICE_ROLE_KEY: "test-only-service" } as Record<string,string>)[name] } });
describe("security boundaries", () => {
  it("admin sessions expire after one hour", async () => {
    const now = 1800000000000;
    const token = await issueToken(secret, "admin", "server", 3600, now);
    expect(await verifyToken(token, secret, "admin", "server", now + 3599000)).toBe(true);
    expect(await verifyToken(token, secret, "admin", "server", now + 3600000)).toBe(false);
  });
  it("rejects tampered tokens and another support session's token", async () => {
    const token = await issueToken(secret, "support", "visitor-A", 3600);
    expect(await verifyToken(token, secret, "support", "visitor-B")).toBe(false);
    expect(await verifyToken(token + "x", secret, "support", "visitor-A")).toBe(false);
  });
  it("accepts only correctly matched passwords", async () => {
    expect(await timingSafeEqual("password", "password")).toBe(true);
    expect(await timingSafeEqual("password", "passworD")).toBe(false);
  });
  it("chat messages are limited to 2000 characters", () => {
    expect(validChatMessage("a".repeat(2000))).toBe(true);
    expect(validChatMessage("a".repeat(2001))).toBe(false);
    expect(validChatMessage({ message: "hello" })).toBe(false);
  });
  it("support identifiers must be random version-four UUIDs", () => {
    expect(UUID_PATTERN.test("ed4e6181-d6c0-4173-aaf8-c8ca9fc3a0cb")).toBe(true);
    expect(UUID_PATTERN.test("known-customer-id")).toBe(false);
  });
  it("encrypts session credentials with a unique nonce and decrypts for authorized export", async () => {
    const session = "test-only-telegram-session";
    const ciphertext = await encryptSession(session, "account_submissions:123", secret);
    expect(ciphertext).not.toContain(session);
    expect(await encryptSession(session, "account_submissions:123", secret)).not.toBe(ciphertext);
    expect(await decryptSession(ciphertext, "account_submissions:123", secret)).toBe(session);
  });
  it("rejects a modified ciphertext, wrong customer context, or wrong encryption key", async () => {
    const ciphertext = await encryptSession("session", "seller:123", secret);
    await expect(decryptSession(ciphertext, "seller:456", secret)).rejects.toThrow();
    await expect(decryptSession(ciphertext, "seller:123", "wrong-key")).rejects.toThrow();
    await expect(decryptSession(ciphertext.slice(0, -5), "seller:123", secret)).rejects.toThrow();
  });
  it("rejects the reusable admin password on protected endpoints", async () => {
    expect(await authenticatedAdmin(new Request("http://localhost/api", {headers:{"x-admin-key":"test-only-password"}}))).toBe(false);
  });
  it("login issues a token bound to the requesting website", async () => {
    const req = new Request("http://localhost/api?action=login", { method:"POST",headers:{origin:"http://localhost:8080","Content-Type":"application/json"},body:JSON.stringify({password:"test-only-password"}) });
    const response = await adminLogin(req);
    expect(response?.status).toBe(200);
    const {token} = await response?.json();
    expect(await authenticatedAdmin(new Request("http://localhost/api",{headers:{origin:"http://localhost:8080","x-admin-key":token}}))).toBe(true);
    expect(await authenticatedAdmin(new Request("http://localhost/api",{headers:{origin:"https://untrusted.example","x-admin-key":token}}))).toBe(false);
  });
  it("does not grant wildcard admin browser access", () => {
    const headers = adminCors(new Request("http://localhost/api",{headers:{origin:"https://untrusted.example"}}));
    expect(headers["Access-Control-Allow-Origin"]).not.toBe("*");
    expect(headers["Access-Control-Allow-Origin"]).not.toBe("https://untrusted.example");
  });
});
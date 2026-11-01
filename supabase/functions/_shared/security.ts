const encoder = new TextEncoder();
export function edgeSecret(name: string): string {
  const runtime = globalThis as typeof globalThis & { Deno?: { env: { get: (key: string) => string | undefined } } };
  return runtime.Deno?.env.get(name) || "";
}
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_CHAT_LENGTH = 2000;
export function validChatMessage(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_CHAT_LENGTH;
}
export function escapeTelegram(value: unknown): string {
  return String(value ?? "").replace(/[\\_*`\[\]]/g, "\\$&");
}
export function encode64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""));
}
export function decode64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), c => c.charCodeAt(0));
}
export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([a, b].map(value => crypto.subtle.digest("SHA-256", encoder.encode(value))));
  const l = new Uint8Array(left), r = new Uint8Array(right);
  let difference = 0;
  for (let i = 0; i < l.length; i++) difference |= l[i] ^ r[i];
  return difference === 0;
}
async function signingKey(secret: string) {
  if (!secret) throw new Error("Signing configuration unavailable");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function issueToken(secret: string, audience: string, subject: string, lifetime: number, now = Date.now()): Promise<string> {
  const payload = encode64(encoder.encode(JSON.stringify({ aud: audience, sub: subject, exp: Math.floor(now / 1000) + lifetime, nonce: crypto.randomUUID() })));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));
  return `${payload}.${encode64(new Uint8Array(signature))}`;
}
export async function verifyToken(token: string, secret: string, audience: string, subject: string, now = Date.now()): Promise<boolean> {
  try {
    if (token.length > 2048) return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payload, signature] = parts;
    if (!await crypto.subtle.verify("HMAC", await signingKey(secret), decode64(signature), encoder.encode(payload))) return false;
    const claims = JSON.parse(new TextDecoder().decode(decode64(payload)));
    return claims.aud === audience && claims.sub === subject && Number.isFinite(claims.exp) && claims.exp > Math.floor(now / 1000);
  } catch { return false; }
}
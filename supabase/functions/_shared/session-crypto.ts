import { encode64, decode64 } from "./security.ts";
const encoder = new TextEncoder();
async function encryptionKey(secret: string) {
  if (!secret) throw new Error("Session encryption unavailable");
  const material = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptSession(value: string, context: string, secret = Deno.env.get("SESSION_ENCRYPTION_KEY") || ""): Promise<string> {
  if (!value) return value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(context) }, await encryptionKey(secret), encoder.encode(value));
  return `enc:v1:${encode64(iv)}:${encode64(new Uint8Array(ciphertext))}`;
}
export async function decryptSession(value: string, context: string, secret = Deno.env.get("SESSION_ENCRYPTION_KEY") || ""): Promise<string> {
  if (!value || !value.startsWith("enc:")) return value;
  try {
    const [prefix, version, ivText, ciphertext, extra] = value.split(":");
    if (prefix !== "enc" || version !== "v1" || extra || !ivText || !ciphertext) throw new Error();
    const iv = decode64(ivText);
    if (iv.length !== 12) throw new Error();
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(context) }, await encryptionKey(secret), decode64(ciphertext));
    return new TextDecoder().decode(plaintext);
  } catch { throw new Error("Stored session could not be decrypted"); }
}
export async function encryptLegacySessions(db: any) {
  let converted = 0;
  for (const [table, field, identity] of [["account_submissions", "session_string", "seller_telegram_id"], ["sell_sessions", "mtproto_session", "chat_id"]]) {
    const { data, error } = await db.from(table).select(`id,${field},${identity}`).not(field, "is", null).neq(field, "").not(field, "like", "enc:%").limit(100);
    if (error) throw new Error("Could not inspect stored sessions");
    for (const row of data || []) {
      const encrypted = await encryptSession(row[field], `${table}:${row[identity]}`);
      const { data: changed, error: updateError } = await db.from(table).update({ [field]: encrypted }).eq("id", row.id).eq(field, row[field]).select("id");
      if (updateError) throw new Error("Could not protect stored session");
      converted += changed?.length || 0;
    }
  }
  return { converted };
}
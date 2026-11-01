import { issueToken, verifyToken, timingSafeEqual } from "./security.ts";
const TRUSTED_ORIGINS = ["https://render-rulebook.lovable.app", "https://id-preview--7b731300-8810-4a48-bb68-4125be0ed0c5.lovable.app", "http://localhost:8080"];
export function adminCors(req: Request) {
  const origin = req.headers.get("origin") || "";
  const allowed = [...TRUSTED_ORIGINS, ...(Deno.env.get("ADMIN_ALLOWED_ORIGINS") || "").split(",").filter(Boolean)];
  const preview = /^https:\/\/[a-z0-9-]*7b731300-8810-4a48-bb68-4125be0ed0c5\.lovable\.app$/.test(origin);
  return { "Access-Control-Allow-Origin": allowed.includes(origin) || preview ? origin : TRUSTED_ORIGINS[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-key", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin" };
}
export async function adminLogin(req: Request): Promise<Response | null> {
  if (req.method !== "POST" || new URL(req.url).searchParams.get("action") !== "login") return null;
  const headers = { ...adminCors(req), "Content-Type": "application/json", "Cache-Control": "no-store" };
  try {
    const { password } = await req.json();
    const expected = Deno.env.get("ADMIN_PASSWORD");
    if (typeof password !== "string" || password.length > 512 || !expected || !await timingSafeEqual(password, expected)) return new Response(JSON.stringify({ error: "Invalid admin password" }), { status: 401, headers });
    const token = await issueToken(Deno.env.get("ADMIN_SESSION_SECRET") || "", "admin", req.headers.get("origin") || "server", 3600);
    return new Response(JSON.stringify({ token, expires_in: 3600 }), { headers });
  } catch { return new Response(JSON.stringify({ error: "Sign-in unavailable" }), { status: 400, headers }); }
}
export async function authenticatedAdmin(req: Request, allowService = false): Promise<boolean> {
  const bearer = req.headers.get("authorization") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (allowService && service && await timingSafeEqual(bearer, `Bearer ${service}`)) return true;
  const token = req.headers.get("x-admin-key") || bearer.replace(/^Bearer /, "");
  return verifyToken(token, Deno.env.get("ADMIN_SESSION_SECRET") || "", "admin", req.headers.get("origin") || "server");
}
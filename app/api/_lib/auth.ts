import { env } from "cloudflare:workers";

type Session = { token: string; role: "applicant" | "hr"; email: string; expires_at: string };

export function getDatabase() {
  if (!env.DB) throw new Error("Database binding is unavailable");
  return env.DB;
}

function readCookie(request: Request, key: string) {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === key) return decodeURIComponent(value.join("="));
  }
  return null;
}

export async function getSession(request: Request, preferredRole?: "applicant" | "hr"): Promise<Session | null> {
  const cookieName = preferredRole === "hr" ? "dfzq_hr_session" : "dfzq_candidate_session";
  const token = readCookie(request, cookieName);
  if (!token) return null;
  const row = await getDatabase()
    .prepare("SELECT token, role, email, expires_at FROM sessions WHERE token = ? AND expires_at > ?")
    .bind(token, new Date().toISOString())
    .first<Session>();
  return row || null;
}

export async function requireRole(request: Request, role: "applicant" | "hr") {
  const session = await getSession(request, role);
  if (!session || session.role !== role) return null;
  return session;
}

export function sessionCookie(token: string, role: "applicant" | "hr") {
  const name = role === "hr" ? "dfzq_hr_session" : "dfzq_candidate_session";
  return `${name}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`;
}

export function clearSessionCookie(role: "applicant" | "hr") {
  const name = role === "hr" ? "dfzq_hr_session" : "dfzq_candidate_session";
  return `${name}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

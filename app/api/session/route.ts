import { clearSessionCookie, getSession } from "../_lib/auth";

export async function GET(request: Request) {
  const role = new URL(request.url).searchParams.get("role") === "hr" ? "hr" : "applicant";
  const session = await getSession(request, role);
  return Response.json(session ? { authenticated: true, role: session.role, email: session.email } : { authenticated: false }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const role = new URL(request.url).searchParams.get("role") === "hr" ? "hr" : "applicant";
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(role) } });
}

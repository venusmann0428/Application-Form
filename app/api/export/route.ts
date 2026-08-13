import { getDatabase, requireRole } from "../_lib/auth";

export async function GET(request: Request) {
  if (!(await requireRole(request, "hr"))) return Response.json({ error: "没有权限" }, { status: 403 });
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() || "";
  if (!email) return Response.json({ error: "请选择申请人" }, { status: 400 });
  const application = await getDatabase().prepare("SELECT * FROM applications WHERE email = ?").bind(email).first<Record<string, unknown>>();
  if (!application) return Response.json({ error: "找不到个案" }, { status: 404 });
  const safeName = email.replace(/[^a-z0-9._-]/gi, "_");
  return new Response(JSON.stringify(application, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename=${safeName}-application-test-data.json`, "Cache-Control": "private, no-store" } });
}

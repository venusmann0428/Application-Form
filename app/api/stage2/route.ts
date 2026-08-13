import { getDatabase, requireRole } from "../_lib/auth";

export async function POST(request: Request) {
  if (!(await requireRole(request, "hr"))) return Response.json({ error: "没有权限" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const email = body.email?.trim().toLowerCase() || "";
  if (!email) return Response.json({ error: "请选择申请人" }, { status: 400 });
  const database = getDatabase();
  const application = await database
    .prepare("SELECT stage1_submitted_at FROM applications WHERE email = ?")
    .bind(email)
    .first<{ stage1_submitted_at: string | null }>();
  if (!application?.stage1_submitted_at) return Response.json({ error: "申请人尚未提交01职位申请" }, { status: 409 });
  await database.prepare("UPDATE applications SET stage2_open = 1, updated_at = ? WHERE email = ?").bind(new Date().toISOString(), email).run();
  return Response.json({ ok: true });
}

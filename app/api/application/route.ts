import { getDatabase, getSession } from "../_lib/auth";

export async function GET(request: Request) {
  const session = (await getSession(request, "applicant")) || (await getSession(request, "hr"));
  if (!session) return Response.json({ error: "请先验证身份" }, { status: 401 });
  const requestedEmail = new URL(request.url).searchParams.get("email")?.trim().toLowerCase();
  const applicationEmail = session.role === "applicant" ? session.email : requestedEmail;
  if (!applicationEmail) return Response.json({ error: "请选择申请人" }, { status: 400 });
  const database = getDatabase();
  const application = await database
    .prepare("SELECT email, stage1_data, stage1_submitted_at, stage2_open, stage2_data, stage2_submitted_at, updated_at FROM applications WHERE email = ?")
    .bind(applicationEmail)
    .first<Record<string, unknown>>();
  const uploads = await database
    .prepare("SELECT id, document_code, filename, content_type, size, created_at FROM uploads WHERE application_email = ? ORDER BY created_at DESC")
    .bind(applicationEmail)
    .all<Record<string, unknown>>();
  return Response.json({ application, uploads: uploads.results }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const session = await getSession(request, "applicant");
  if (!session || session.role !== "applicant") return Response.json({ error: "没有权限" }, { status: 403 });
  const body = (await request.json()) as { stage?: number; data?: unknown; submit?: boolean };
  const stage = body.stage === 2 ? 2 : 1;
  const payload = JSON.stringify(body.data || {});
  if (payload.length > 2_000_000) return Response.json({ error: "资料过大" }, { status: 413 });
  const database = getDatabase();
  const applicationEmail = session.email;
  const now = new Date().toISOString();
  if (stage === 2) {
    const state = await database.prepare("SELECT stage2_open FROM applications WHERE email = ?").bind(applicationEmail).first<{ stage2_open: number }>();
    if (!state?.stage2_open) return Response.json({ error: "第二阶段尚未开放" }, { status: 403 });
    await database
      .prepare("UPDATE applications SET stage2_data = ?, stage2_submitted_at = CASE WHEN ? = 1 THEN ? ELSE stage2_submitted_at END, updated_at = ? WHERE email = ?")
      .bind(payload, body.submit ? 1 : 0, now, now, applicationEmail)
      .run();
  } else {
    await database
      .prepare("UPDATE applications SET stage1_data = ?, stage1_submitted_at = CASE WHEN ? = 1 THEN ? ELSE stage1_submitted_at END, updated_at = ? WHERE email = ?")
      .bind(payload, body.submit ? 1 : 0, now, now, applicationEmail)
      .run();
  }
  return Response.json({ ok: true, savedAt: now });
}

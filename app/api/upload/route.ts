import { env } from "cloudflare:workers";
import { getDatabase, requireRole } from "../_lib/auth";

export async function POST(request: Request) {
  const session = await requireRole(request, "applicant");
  if (!session) return Response.json({ error: "没有权限" }, { status: 403 });
  const form = await request.formData();
  const file = form.get("file");
  const documentCode = String(form.get("documentCode") || "attachment").slice(0, 120);
  if (!(file instanceof File)) return Response.json({ error: "没有选择文件" }, { status: 400 });
  if (file.size > 15 * 1024 * 1024) return Response.json({ error: "文件不可超过15MB" }, { status: 413 });
  if (!env.UPLOADS) return Response.json({ error: "文件储存服务未连接" }, { status: 500 });
  const id = crypto.randomUUID();
  const objectKey = `${encodeURIComponent(session.email)}/${id}`;
  await env.UPLOADS.put(objectKey, file.stream(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
  await getDatabase()
    .prepare("INSERT INTO uploads (id, application_email, document_code, object_key, filename, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, session.email, documentCode, objectKey, file.name, file.type || "application/octet-stream", file.size, new Date().toISOString())
    .run();
  return Response.json({ ok: true, id, filename: file.name });
}

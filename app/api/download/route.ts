import { env } from "cloudflare:workers";
import { getDatabase, requireRole } from "../_lib/auth";

export async function GET(request: Request) {
  if (!(await requireRole(request, "hr"))) return Response.json({ error: "没有权限" }, { status: 403 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "缺少文件编号" }, { status: 400 });
  const row = await getDatabase().prepare("SELECT object_key, filename, content_type FROM uploads WHERE id = ?").bind(id).first<{ object_key: string; filename: string; content_type: string }>();
  if (!row || !env.UPLOADS) return Response.json({ error: "找不到文件" }, { status: 404 });
  const object = await env.UPLOADS.get(row.object_key);
  if (!object) return Response.json({ error: "找不到文件" }, { status: 404 });
  const safeName = row.filename.replace(/[\r\n"\\]/g, "_");
  return new Response(object.body, { headers: { "Content-Type": row.content_type, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`, "Cache-Control": "private, no-store" } });
}

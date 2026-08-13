import jsZipSource from "../../../private/form/assets/jszip.min.js?raw";
import pdfLibSource from "../../../private/form/assets/pdf-lib.min.js?raw";
import { getDatabase, getSession } from "../_lib/auth";

const textAssets: Record<string, { body: string; type: string }> = {
  "assets/jszip.min.js": { body: jsZipSource, type: "text/javascript; charset=utf-8" },
  "assets/pdf-lib.min.js": { body: pdfLibSource, type: "text/javascript; charset=utf-8" },
};

async function canAccess(request: Request) {
  const hr = await getSession(request, "hr");
  if (hr?.role === "hr") return true;
  const applicant = await getSession(request, "applicant");
  if (applicant?.role === "applicant") {
    const row = await getDatabase()
      .prepare("SELECT stage1_submitted_at, stage2_open FROM applications WHERE email = ?")
      .bind(applicant.email)
      .first<{ stage1_submitted_at: string | null; stage2_open: number }>();
    return Boolean(row?.stage1_submitted_at && row.stage2_open);
  }
  return false;
}

export async function GET(request: Request) {
  if (!(await canAccess(request))) {
    return Response.json({ error: "第二阶段尚未开放" }, { status: 403 });
  }

  const path = new URL(request.url).searchParams.get("path") || "";
  const textAsset = textAssets[path];
  if (textAsset) {
    return new Response(textAsset.body, {
      headers: {
        "Content-Type": textAsset.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return Response.json(
    { error: "HR／隐私附件未包含在公开源码仓库中" },
    { status: 404 },
  );
}

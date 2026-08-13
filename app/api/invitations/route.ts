import { env } from "cloudflare:workers";
import { getDatabase, requireRole } from "../_lib/auth";

const COMPANIES = [
  "东方金融控股（香港）有限公司",
  "东证国际金融集团有限公司",
  "东方证券（香港）有限公司",
  "东方期货（香港）有限公司",
  "东方资产管理（香港）有限公司",
  "东方融资（香港）有限公司",
  "东证科技（深圳）有限公司",
];

function sixDigitCode() {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String(100000 + (values[0] % 900000));
}

type MailConfig = {
  MICROSOFT_TENANT_ID?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  MICROSOFT_SENDER_EMAIL?: string;
};

async function sendInvitationEmail(input: {
  email: string;
  position: string;
  company: string;
  code: string;
  invitationUrl: string;
}) {
  const config = env as unknown as MailConfig;
  const tenantId = config.MICROSOFT_TENANT_ID?.trim();
  const clientId = config.MICROSOFT_CLIENT_ID?.trim();
  const clientSecret = config.MICROSOFT_CLIENT_SECRET?.trim();
  const sender = config.MICROSOFT_SENDER_EMAIL?.trim() || "recruit@dfzq.com.hk";
  if (!tenantId || !clientId || !clientSecret) return { sent: false, status: "not_configured" as const };

  const tokenBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });
  const tokenResponse = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody,
  });
  if (!tokenResponse.ok) return { sent: false, status: "authentication_failed" as const };
  const tokenData = (await tokenResponse.json()) as { access_token?: string };
  if (!tokenData.access_token) return { sent: false, status: "authentication_failed" as const };

  const mailResponse = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        subject: `${input.company}｜职位申请资料填写邀请`,
        body: {
          contentType: "HTML",
          content: `<p>您好：</p><p>感谢您申请<strong>${escapeHtml(input.position)}</strong>职位。请使用以下专属链接填写申请资料：</p><p><a href="${escapeHtml(input.invitationUrl)}">打开 Application Form</a></p><p>电邮验证码：<strong style="font-size:20px;letter-spacing:3px">${input.code}</strong></p><p>本验证码于24小时内有效。请勿转发本电邮或专属链接。</p><p>人力资源部<br>${escapeHtml(input.company)}</p>`,
        },
        toRecipients: [{ emailAddress: { address: input.email } }],
      },
      saveToSentItems: true,
    }),
  });
  return mailResponse.ok ? { sent: true, status: "sent" as const } : { sent: false, status: "send_failed" as const };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] || character);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim();
  const database = getDatabase();

  if (token) {
    const invitation = await database
      .prepare("SELECT email, position, company, code_expires_at FROM invitations WHERE token = ?")
      .bind(token)
      .first<Record<string, string>>();
    if (!invitation || invitation.code_expires_at <= new Date().toISOString()) {
      return Response.json({ error: "邀请链接无效或已过期" }, { status: 404 });
    }
    return Response.json(
      {
        invitation: {
          email: invitation.email,
          position: invitation.position,
          company: invitation.company,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (!(await requireRole(request, "hr"))) return Response.json({ error: "没有权限" }, { status: 403 });
  const rows = await database
    .prepare(`SELECT i.email, i.position, i.company, i.token, i.verification_code, i.code_expires_at, i.created_at,
      a.stage1_submitted_at, a.stage2_open, a.stage2_submitted_at
      FROM invitations i LEFT JOIN applications a ON a.email = i.email ORDER BY i.created_at DESC`)
    .all<Record<string, unknown>>();
  return Response.json({ invitations: rows.results }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!(await requireRole(request, "hr"))) return Response.json({ error: "没有权限" }, { status: 403 });
  const body = (await request.json()) as { email?: string; position?: string; company?: string };
  const email = body.email?.trim().toLowerCase() || "";
  const position = body.position?.trim() || "";
  const company = body.company?.trim() || "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "请输入有效的申请人电邮" }, { status: 400 });
  if (!position) return Response.json({ error: "请输入申请职位" }, { status: 400 });
  if (!COMPANIES.includes(company)) return Response.json({ error: "请选择申请公司" }, { status: 400 });

  const database = getDatabase();
  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const code = sixDigitCode();
  const now = new Date().toISOString();
  const codeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare(`INSERT INTO invitations (id, token, email, position, company, verification_code, code_expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET token = excluded.token, position = excluded.position, company = excluded.company,
      verification_code = excluded.verification_code, code_expires_at = excluded.code_expires_at, created_at = excluded.created_at`)
    .bind(id, token, email, position, company, code, codeExpiresAt, now)
    .run();
  await database
    .prepare("INSERT INTO applications (email, stage1_data, stage2_open, stage2_data, updated_at) VALUES (?, '{}', 0, '{}', ?) ON CONFLICT(email) DO NOTHING")
    .bind(email, now)
    .run();

  const invitationUrl = `${new URL(request.url).origin}/?invite=${encodeURIComponent(token)}`;
  const delivery = await sendInvitationEmail({ email, position, company, code, invitationUrl });
  return Response.json({ invitation: { email, position, company, code, invitationUrl, expiresAt: codeExpiresAt, emailSent: delivery.sent, deliveryStatus: delivery.status } }, { headers: { "Cache-Control": "private, no-store" } });
}

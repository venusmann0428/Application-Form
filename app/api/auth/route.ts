import { env } from "cloudflare:workers";
import { getDatabase, sessionCookie } from "../_lib/auth";

type AccessConfig = {
  HR_TEST_ACCESS_CODE?: string;
  HR_TEST_ALLOWED_EMAILS?: string;
};

type AttemptRow = { attempts: number; window_start: string; locked_until: string | null };

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

async function hashKey(value: string) {
  const bytes = new TextEncoder().encode(value);
  let first = 2166136261;
  let second = 2246822519;
  for (const byte of bytes) {
    first = Math.imul(first ^ byte, 16777619);
    second = Math.imul(second ^ byte, 3266489917);
  }
  return `${first >>> 0}:${second >>> 0}`;
}

async function safeEqual(left: string, right: string) {
  const [leftHash, rightHash] = await Promise.all([hashKey(left), hashKey(right)]);
  let difference = leftHash.length ^ rightHash.length;
  for (let index = 0; index < Math.max(leftHash.length, rightHash.length); index += 1) {
    difference |= (leftHash.charCodeAt(index) || 0) ^ (rightHash.charCodeAt(index) || 0);
  }
  return difference === 0;
}

async function attemptKey(request: Request, role: "applicant" | "hr", identifier: string) {
  const address = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return hashKey(`${role}\u0000${identifier}\u0000${address}`);
}

async function isLocked(key: string) {
  const row = await getDatabase()
    .prepare("SELECT attempts, window_start, locked_until FROM auth_attempts WHERE key = ?")
    .bind(key)
    .first<AttemptRow>();
  return Boolean(row?.locked_until && row.locked_until > new Date().toISOString());
}

async function recordFailure(key: string) {
  const database = getDatabase();
  const now = new Date();
  const nowIso = now.toISOString();
  const row = await database
    .prepare("SELECT attempts, window_start, locked_until FROM auth_attempts WHERE key = ?")
    .bind(key)
    .first<AttemptRow>();
  const inWindow = Boolean(row && new Date(row.window_start).getTime() > now.getTime() - ATTEMPT_WINDOW_MS);
  const attempts = inWindow ? row!.attempts + 1 : 1;
  const windowStart = inWindow ? row!.window_start : nowIso;
  const lockedUntil = attempts >= MAX_ATTEMPTS ? new Date(now.getTime() + ATTEMPT_WINDOW_MS).toISOString() : null;
  await database
    .prepare(`INSERT INTO auth_attempts (key, attempts, window_start, locked_until) VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET attempts = excluded.attempts, window_start = excluded.window_start, locked_until = excluded.locked_until`)
    .bind(key, attempts, windowStart, lockedUntil)
    .run();
}

async function clearFailures(key: string) {
  await getDatabase().prepare("DELETE FROM auth_attempts WHERE key = ?").bind(key).run();
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { role?: string; code?: string; inviteToken?: string; email?: string };
  const role = body.role === "hr" ? "hr" : "applicant";
  const database = getDatabase();
  const submittedCode = body.code?.trim().slice(0, 128) || "";
  let expectedCode = "";
  let email = "";
  let identifier = "";

  if (role === "hr") {
    const config = env as unknown as AccessConfig;
    email = body.email?.trim().toLowerCase() || "";
    const allowedEmails = new Set((config.HR_TEST_ALLOWED_EMAILS || "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean));
    expectedCode = config.HR_TEST_ACCESS_CODE?.trim() || "";
    if (!expectedCode || allowedEmails.size === 0) return Response.json({ error: "HR测试入口尚未完成设置" }, { status: 503 });
    if (!allowedEmails.has(email)) return Response.json({ error: "公司电邮或密码不正确" }, { status: 401 });
    identifier = email;
  } else {
    const inviteToken = body.inviteToken?.trim() || "";
    if (!inviteToken) return Response.json({ error: "请使用HR发送的专属邀请链接" }, { status: 400 });
    const invitation = await database
      .prepare("SELECT email, verification_code, code_expires_at FROM invitations WHERE token = ?")
      .bind(inviteToken)
      .first<{ email: string; verification_code: string; code_expires_at: string }>();
    if (!invitation || invitation.code_expires_at <= new Date().toISOString()) return Response.json({ error: "邀请链接无效或已过期" }, { status: 401 });
    expectedCode = invitation.verification_code;
    email = invitation.email;
    identifier = inviteToken;
  }

  const key = await attemptKey(request, role, identifier);
  if (await isLocked(key)) return Response.json({ error: "尝试次数过多，请15分钟后再试" }, { status: 429, headers: { "Retry-After": "900" } });
  if (!submittedCode || !(await safeEqual(submittedCode, expectedCode))) {
    await recordFailure(key);
    return Response.json({ error: role === "hr" ? "公司电邮或密码不正确" : "验证码不正确" }, { status: 401 });
  }
  await clearFailures(key);

  const now = new Date().toISOString();
  if (role === "applicant") {
    await database
      .prepare("INSERT INTO applications (email, stage1_data, stage2_open, stage2_data, updated_at) VALUES (?, '{}', 0, '{}', ?) ON CONFLICT(email) DO NOTHING")
      .bind(email, now)
      .run();
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database.prepare("INSERT INTO sessions (token, role, email, expires_at) VALUES (?, ?, ?, ?)").bind(token, role, email, expiresAt).run();
  return Response.json({ ok: true, role, email }, { headers: { "Set-Cookie": sessionCookie(token, role), "Cache-Control": "no-store" } });
}

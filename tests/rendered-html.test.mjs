import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { filterApplicantFormShell } from "../app/api/_lib/form-visibility.js";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, { headers: { accept: "text/html" } }),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the protected applicant invitation page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /Application Form｜测试服务器版/);
  assert.match(html, /专属邀请/);
  assert.match(html, /本页面只用于流程测试/);
  assert.doesNotMatch(html, /482731|731904|进入人力控制台|HR 内部测试入口/);
});

test("server-renders the separate HR password gate", async () => {
  const response = await render("/hr");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /HR身份验证/);
  assert.match(html, /公司电邮/);
  assert.match(html, /内部测试密码/);
  assert.match(html, /显示密码/);
  assert.doesNotMatch(html, /482731|731904|页面显示的HR测试验证码/);
});

test("keeps credentials server-side and removes public code disclosure", async () => {
  const [authRoute, invitationRoute, applicantPage] = await Promise.all([
    readFile(new URL("../app/api/auth/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/invitations/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(authRoute, /HR_TEST_ACCESS_CODE/);
  assert.match(authRoute, /HR_TEST_ALLOWED_EMAILS/);
  assert.match(authRoute, /MAX_ATTEMPTS = 5/);
  assert.match(authRoute, /auth_attempts/);
  assert.doesNotMatch(`${authRoute}\n${applicantPage}`, /482731|731904/);
  assert.doesNotMatch(invitationRoute, /testCode:\s*invitation\.verification_code/);
  assert.doesNotMatch(applicantPage, /testCode|测试验证码<\/span><strong>/);
});

test("never sends unauthorized workflow tabs to applicants", () => {
  const shell = `<main><div class="tabs"><button class="tab active" data-target="application">01</button><button class="tab" data-target="onboarding">02</button><button class="tab" data-target="hr">03</button></div><section class="panel active" id="application"><section>nested</section></section><section class="panel" id="onboarding"><section>nested</section></section><section class="panel" id="hr"><section>nested</section></section></main>`;
  const stageOne = filterApplicantFormShell(shell, false);
  assert.match(stageOne, /class="tab server-locked" data-target="onboarding"/);
  assert.match(stageOne, /aria-disabled="true"/);
  assert.doesNotMatch(stageOne, /data-target="hr"|id="(?:onboarding|hr)"/);
  assert.match(stageOne, /data-target="application"/);

  const stageTwo = filterApplicantFormShell(shell, true);
  assert.match(stageTwo, /data-target="onboarding"/);
  assert.doesNotMatch(stageTwo, /data-target="hr"/);
  assert.match(stageTwo, /id="hr" hidden aria-hidden="true" style="display:none!important"/);
});

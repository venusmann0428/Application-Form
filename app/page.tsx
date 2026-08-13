"use client";

import { FormEvent, useEffect, useState } from "react";

type Invitation = { email: string; position: string; company: string };

export default function ApplicantAccessPage() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [invitationLoading, setInvitationLoading] = useState(true);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("invite")?.trim() || "";
    setInviteToken(token);
    if (token) {
      fetch(`/api/invitations?token=${encodeURIComponent(token)}`, { cache: "no-store" })
        .then(async (response) => ({ ok: response.ok, data: await response.json() }))
        .then(({ ok, data }) => {
          if (!ok) { setMessage(data.error || "邀请链接无效或已过期。"); return; }
          setInvitation(data.invitation);
        })
        .catch(() => setMessage("未能读取邀请资料，请稍后重试。"))
        .finally(() => setInvitationLoading(false));
    } else {
      setInvitationLoading(false);
    }
    fetch("/api/session?role=applicant", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setVerified(Boolean(data.authenticated));
        setVerifiedEmail(data.email || "");
      })
      .catch(() => setVerified(false));
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "applicant", code: code.trim(), inviteToken }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(data.error || "验证码不正确，请重新输入。");
      return;
    }
    window.location.href = "/application";
  }

  return (
    <main className="access-page">
      <header className="brandbar">
        <img src="/logo.jpg" alt="公司 Logo" />
        <span>APPLICATION FORM</span>
      </header>

      <section className="access-shell">
        <div className="access-intro">
          <span className="env-pill">TEST SERVER · 测试环境</span>
          <h1>验证身份后继续填写</h1>
          <p>欢迎您申请东证国际金融集团有限公司的职位，感谢您抽出时间填写申请资料，预祝您面试顺利！</p>
          <div className="security-note">
            <b>本页面只用于流程测试</b>
            <span>请勿填写真实身份证、银行账户或其他敏感资料。</span>
          </div>
        </div>

        <div className="access-card">
          <div className="card-heading">
            <span className="step-badge">01</span>
            <div><small>申请人身份验证</small><h2>专属邀请</h2></div>
          </div>

          {invitationLoading ? (
            <div className="invite-loading">正在读取专属邀请…</div>
          ) : invitation ? (
            <>
              <label className="display-field"><span>申请人电邮</span><b>{invitation.email}</b></label>
              <div className="invite-summary">
                <div><span>申请职位</span><b>{invitation.position}</b></div>
                <div><span>申请公司</span><b>{invitation.company}</b></div>
              </div>
              <form onSubmit={verify}>
                <label className="code-field">
                  <span>请输入HR提供的六位验证码</span>
                  <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" aria-label="六位验证码" autoFocus required />
                </label>
                <button className="primary-button" type="submit">验证并进入申请表</button>
              </form>
            </>
          ) : (
            <div className="access-lock">
              <b>请使用东证国际发送的专属链接</b>
              <p>每位申请人均有独立链接及验证码；如链接失效，请联络人力资源部重新发送。</p>
            </div>
          )}

          {message && <p className="form-message" role="status">{message}</p>}
          {verified && <a className="resume-link" href="/application">继续 {verifiedEmail ? `${verifiedEmail} 的` : "上次"}填写 →</a>}
        </div>
      </section>
    </main>
  );
}

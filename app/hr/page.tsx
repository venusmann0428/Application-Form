"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

const COMPANIES = [
  "东方金融控股（香港）有限公司",
  "东证国际金融集团有限公司",
  "东方证券（香港）有限公司",
  "东方期货（香港）有限公司",
  "东方资产管理（香港）有限公司",
  "东方融资（香港）有限公司",
  "东证科技（深圳）有限公司",
];

type Upload = { id: string; document_code: string; filename: string; size: number };
type InvitationRow = {
  email: string;
  position: string;
  company: string;
  token: string;
  verification_code: string;
  code_expires_at: string;
  stage1_submitted_at?: string | null;
  stage2_open?: number;
  stage2_submitted_at?: string | null;
};
type InvitationResult = {
  email: string;
  position: string;
  company: string;
  code: string;
  invitationUrl: string;
  expiresAt: string;
  emailSent: boolean;
  deliveryStatus: string;
};

export default function HrPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [hrEmail, setHrEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [selectedEmail, setSelectedEmail] = useState("");
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePosition, setInvitePosition] = useState("");
  const [inviteCompany, setInviteCompany] = useState(COMPANIES[1]);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteResult, setInviteResult] = useState<InvitationResult | null>(null);

  const loadInvitations = useCallback(async () => {
    const response = await fetch("/api/invitations", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setInvitations(data.invitations || []);
  }, []);

  useEffect(() => {
    fetch("/api/session?role=hr", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        setHrEmail(data.email || "");
        if (data.authenticated) loadInvitations();
      });
  }, [loadInvitations]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "hr", email: loginEmail, code: password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "公司电邮或密码不正确。"); return; }
    setAuthenticated(true);
    setHrEmail(data.email || loginEmail.trim().toLowerCase());
    setPassword("");
    await loadInvitations();
  }

  async function sendInvitation(event: FormEvent) {
    event.preventDefault();
    setInviteBusy(true);
    setInviteResult(null);
    const response = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, position: invitePosition, company: inviteCompany }),
    });
    const data = await response.json().catch(() => ({}));
    setInviteBusy(false);
    if (!response.ok) { setMessage(data.error || "未能建立邀请，请重试。"); return; }
    setMessage("");
    setInviteResult(data.invitation);
    await loadInvitations();
  }

  async function openStageTwo(email: string) {
    const response = await fetch("/api/stage2", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(data.error || "未能开放第二阶段，请重新登入。");
      return;
    }
    setMessage(`已为 ${email} 开放第二阶段。`);
    await loadInvitations();
  }

  async function loadUploads(email: string) {
    const response = await fetch(`/api/application?email=${encodeURIComponent(email)}`, { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "未能读取附件。"); return; }
    setSelectedEmail(email);
    setUploads(data.uploads || []);
  }

  async function copyText(value: string, successMessage: string) {
    await navigator.clipboard.writeText(value);
    setMessage(successMessage);
  }

  async function logout() {
    await fetch("/api/session?role=hr", { method: "DELETE" });
    setAuthenticated(false);
    setHrEmail("");
    setPassword("");
  }

  return (
    <main className="hr-page">
      <section className="hr-hero"><small>INTERNAL TEST CONSOLE</small><h1>人力控制台</h1><p>只供获批准的内部测试人员使用</p></section>
      <section className="hr-main">
        {!authenticated ? (
          <div className="hr-card hr-login-box">
            <h2>HR身份验证</h2>
            <p>请使用已登记的公司电邮及内部测试密码登入。连续输入错误五次会暂停15分钟。</p>
            <form className="hr-login-form" onSubmit={verify}>
              <label><span>公司电邮</span><input type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} autoComplete="username" placeholder="name@dfzq.com.hk" required autoFocus /></label>
              <div className="hr-secret-field">
                <label htmlFor="hr-test-password">内部测试密码</label>
                <span className="password-input-wrap">
                  <input id="hr-test-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="请输入内部测试密码" required />
                  <button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "隐藏密码" : "显示密码"} aria-pressed={showPassword} title={showPassword ? "隐藏密码" : "显示密码"}>
                    <span className={`eye-icon ${showPassword ? "is-visible" : ""}`} aria-hidden="true" />
                  </button>
                </span>
              </div>
              <button className="primary-button" type="submit">验证并进入控制台</button>
            </form>
            {message && <p className="form-message" role="status">{message}</p>}
          </div>
        ) : (
          <>
            <div className="hr-card invite-card">
              <h2>发送申请邀请</h2><button className="logout-link" onClick={logout} type="button">退出 {hrEmail}</button>
              <p>输入申请资料后，系统会建立独立链接及六位验证码。Microsoft 365尚未连接期间，请手动把两者发送给测试同事。</p>
              <form className="invite-form" onSubmit={sendInvitation}>
                <label><span>申请人电邮 *</span><input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@example.com" required /></label>
                <label><span>申请职位 *</span><input value={invitePosition} onChange={(event) => setInvitePosition(event.target.value)} placeholder="例如：人力资源主任" required /></label>
                <label><span>申请公司 *</span><select value={inviteCompany} onChange={(event) => setInviteCompany(event.target.value)}>{COMPANIES.map((company) => <option key={company}>{company}</option>)}</select></label>
                <button className="primary-button invite-submit" disabled={inviteBusy} type="submit">{inviteBusy ? "正在建立邀请…" : "建立申请邀请"}</button>
              </form>
              {inviteResult && (
                <div className={`invite-result ${inviteResult.emailSent ? "mail-sent" : "mail-pending"}`}>
                  <div className="invite-result-heading"><div><small>专属邀请已建立</small><b>{inviteResult.email}</b></div><span>{inviteResult.emailSent ? "电邮已寄出" : "请手动发送"}</span></div>
                  <label><span>申请人专属链接</span><input readOnly value={inviteResult.invitationUrl} /></label>
                  <div className="invite-code"><span>独立验证码</span><strong>{inviteResult.code}</strong><small>24小时内有效</small></div>
                  <div className="invite-actions">
                    <button className="small-button" onClick={() => copyText(inviteResult.invitationUrl, "专属Link已复制。")} type="button">复制专属Link</button>
                    <button className="small-button" onClick={() => copyText(inviteResult.code, "验证码已复制。")} type="button">复制验证码</button>
                    <a className="small-button primary" href={inviteResult.invitationUrl} target="_blank" rel="noreferrer">另开页面测试</a>
                  </div>
                  {!inviteResult.emailSent && <p>现阶段系统不会声称已寄出电邮。公司IT完成Microsoft 365授权后，才会由recruit@dfzq.com.hk自动寄出。</p>}
                </div>
              )}
              {message && <p className="form-message" role="status">{message}</p>}
            </div>

            <div className="hr-card">
              <h2>已建立邀请</h2><p>每个申请人使用自己的专属链接及验证码，资料会分开储存。</p>
              {invitations.length > 0 ? (
                <div className="invitation-list">
                  {invitations.map((item) => {
                    const url = `${window.location.origin}/?invite=${encodeURIComponent(item.token)}`;
                    return <div className="candidate-row" key={item.email}>
                      <div><small>申请人</small><b>{item.email}</b><small>{item.company}</small></div>
                      <div><small>申请职位</small><b>{item.position}</b></div>
                      <div><small>申请进度</small><span className={`status-tag ${item.stage1_submitted_at ? "ready" : ""}`}>{item.stage2_submitted_at ? "02已提交" : item.stage2_open ? "02已开放" : item.stage1_submitted_at ? "01已提交" : "等待填写"}</span></div>
                      <div className="row-actions">
                        <button className="small-button" onClick={() => copyText(url, item.stage2_open ? "02入职Link已复制。" : "01申请Link已复制。")} type="button">复制专属Link</button>
                        <button className="small-button" onClick={() => copyText(item.verification_code, "验证码已复制。")} type="button">复制验证码</button>
                        <a className="small-button download-link" href={url} target="_blank" rel="noreferrer">打开</a>
                        <button className="small-button primary stage-control" onClick={() => openStageTwo(item.email)} disabled={Boolean(item.stage2_open) || !item.stage1_submitted_at} type="button">{item.stage2_open ? "02 入职资料已开放" : item.stage1_submitted_at ? "开放02入职资料" : "需先提交01"}</button>
                        <button className="small-button" onClick={() => loadUploads(item.email)} type="button">查看附件</button>
                        <a className="small-button download-link" href={`/api/export?email=${encodeURIComponent(item.email)}`}>下载数据</a>
                      </div>
                    </div>;
                  })}
                </div>
              ) : <div className="test-warning">尚未建立邀请。请先在上方输入测试同事电邮。</div>}
              <div className="test-warning">这是测试环境，请三位测试同事只使用虚构资料，不要输入真实身份证、银行账户或其他敏感资料。</div>
            </div>

            {selectedEmail && (
              <div className="hr-card">
                <h2>已上传附件</h2>
                <p>{selectedEmail} · {uploads.length ? `服务器已收到 ${uploads.length} 份附件。` : "尚未收到附件。"}</p>
                <div className="upload-list">
                  {uploads.map((item) => <div className="upload-item" key={item.id}><div><b>{item.filename}</b><small>{item.document_code} · {(item.size / 1024).toFixed(1)} KB</small></div><a href={`/api/download?id=${encodeURIComponent(item.id)}`}>下载</a></div>)}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

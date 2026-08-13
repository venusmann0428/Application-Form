"use client";

import { useEffect, useRef, useState } from "react";

type ApplicationRecord = {
  stage1_data?: string;
  stage1_submitted_at?: string | null;
  stage2_open?: number;
  stage2_data?: string;
  stage2_submitted_at?: string | null;
};

type SavedPanel = {
  fields?: Array<{ value: string; checked: boolean }>;
  repeatCounts?: number[];
  positionCounts?: number[];
};

export default function ApplicationPage() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState("正在连接…");
  const [application, setApplication] = useState<ApplicationRecord | null>(null);
  const [applicantEmail, setApplicantEmail] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/session?role=applicant", { cache: "no-store" }).then((response) => response.json()),
      fetch("/api/application", { cache: "no-store" }).then(async (response) => ({ ok: response.ok, data: await response.json() })),
    ]).then(([session, result]) => {
      if (!session.authenticated || !result.ok) {
        window.location.replace("/");
        return;
      }
      setApplicantEmail(session.email || "");
      setApplication(result.data.application || {});
      setReady(true);
      setSaveState("已连接安全储存");
    }).catch(() => window.location.replace("/"));
  }, []);

  async function logout() {
    await fetch("/api/session?role=applicant", { method: "DELETE" });
    window.location.href = "/";
  }

  function parseSaved(value?: string) {
    try { return JSON.parse(value || "{}") as SavedPanel; } catch { return {} as SavedPanel; }
  }

  function serializePanel(doc: Document, panelId: string): SavedPanel {
    const panel = doc.getElementById(panelId);
    if (!panel) return {};
    const fields = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea"))
      .filter((field) => !["file", "button", "submit", "hidden"].includes((field.getAttribute("type") || "").toLowerCase()))
      .map((field) => ({ value: field.value, checked: "checked" in field ? field.checked : false }));
    return {
      fields,
      repeatCounts: Array.from(panel.querySelectorAll<HTMLElement>(".repeat-list")).map((list) => list.children.length),
      positionCounts: Array.from(panel.querySelectorAll<HTMLElement>(".position-list")).map((list) => list.children.length),
    };
  }

  function restorePanel(doc: Document, panelId: string, saved: SavedPanel) {
    const panel = doc.getElementById(panelId);
    if (!panel) return;
    Array.from(panel.querySelectorAll<HTMLElement>(".repeat-list")).forEach((list, index) => {
      const desired = saved.repeatCounts?.[index] || 1;
      const add = list.parentElement?.querySelector<HTMLButtonElement>(".add-btn");
      while (add && list.children.length < desired) add.click();
    });
    Array.from(panel.querySelectorAll<HTMLElement>(".position-list")).forEach((list, index) => {
      const desired = saved.positionCounts?.[index] || 1;
      const add = list.parentElement?.querySelector<HTMLButtonElement>(".add-btn");
      while (add && list.children.length < desired) add.click();
    });
    const fields = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea"))
      .filter((field) => !["file", "button", "submit", "hidden"].includes((field.getAttribute("type") || "").toLowerCase()));
    fields.forEach((field, index) => {
      const value = saved.fields?.[index];
      if (!value) return;
      field.value = value.value;
      if ("checked" in field) field.checked = value.checked;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  async function savePanel(doc: Document, stage: 1 | 2, submit = false) {
    setSaveState(submit ? "正在提交…" : "正在储存…");
    const panelId = stage === 1 ? "application" : "onboarding";
    const response = await fetch("/api/application", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, data: serializePanel(doc, panelId), submit }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      setSaveState(result.error || "储存失败，请重试");
      return false;
    }
    setSaveState(submit ? "已安全提交" : "已自动储存");
    return true;
  }

  async function uploadFile(input: HTMLInputElement, file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("documentCode", input.id || input.closest(".file-task")?.querySelector("b")?.textContent || "attachment");
    setSaveState(`正在上传 ${file.name}…`);
    const response = await fetch("/api/upload", { method: "POST", body: form });
    setSaveState(response.ok ? `已上传 ${file.name}` : `${file.name} 上传失败`);
  }

  async function handleFrameLoad() {
    const doc = frameRef.current?.contentDocument;
    if (!doc || !application) return;

    const stage2Open = Boolean(application.stage1_submitted_at && application.stage2_open);
    const style = doc.createElement("style");
    style.textContent = `.tabs{grid-template-columns:repeat(2,minmax(0,1fr))!important}.tab[data-target="hr"],#hr{display:none!important}.server-locked{position:relative;opacity:1!important;cursor:not-allowed!important;background:#f1f3f6!important;color:#596372!important;border-color:#d8dde4!important}.server-locked .tab-no{background:#dfe3e8!important;color:#697382!important}.server-locked small{color:#687382!important}.server-locked::after{content:"锁定";margin-left:auto;padding:5px 8px;border-radius:999px;background:#e1e5ea;color:#586270;font-size:10px;font-weight:900}.server-note{font-weight:850!important}`;
    doc.head.appendChild(style);
    const offline = doc.querySelector<HTMLElement>(".offline");
    if (offline) offline.textContent = "测试服务器 · 自动储存";
    const footer = doc.querySelector<HTMLElement>("footer span");
    if (footer) footer.textContent = "Application Form · 测试服务器版";
    doc.querySelector<HTMLElement>('.tab[data-target="hr"]')?.remove();
    const hrPanel = doc.querySelector<HTMLElement>("#hr");
    if (hrPanel) { hrPanel.hidden = true; hrPanel.setAttribute("aria-hidden", "true"); hrPanel.style.setProperty("display", "none", "important"); }
    if (!stage2Open) {
      doc.querySelector<HTMLElement>("#onboarding")?.remove();
    }

    restorePanel(doc, "application", parseSaved(application.stage1_data));
    restorePanel(doc, "onboarding", parseSaved(application.stage2_data));

    const onboardingTab = doc.querySelector<HTMLButtonElement>('.tab[data-target="onboarding"]');
    if (!stage2Open && onboardingTab) {
      onboardingTab.classList.add("server-locked");
      onboardingTab.setAttribute("aria-disabled", "true");
      onboardingTab.title = "确认录用后由HR开放";
      const note = onboardingTab.querySelector("small");
      if (note) note.textContent = "确认录用后由HR开放";
    }
    doc.addEventListener("click", async (event) => {
      const target = event.target as HTMLElement;
      const tab = target.closest<HTMLButtonElement>('.tab[data-target="onboarding"]');
      if (tab && !stage2Open) {
        event.preventDefault(); event.stopImmediatePropagation();
        setSaveState("第二阶段将在确认录用后由HR开放");
        return;
      }
      const stepOneButton = target.closest<HTMLButtonElement>("#previewStep2");
      if (stepOneButton) {
        event.preventDefault(); event.stopImmediatePropagation();
        const ok = await savePanel(doc, 1, true);
        if (ok) {
          stepOneButton.textContent = "职位申请已提交";
          if (stage2Open) onboardingTab?.click();
        }
        return;
      }
      const stepTwoButton = target.closest<HTMLButtonElement>("#completeOnboarding");
      if (stepTwoButton && !stepTwoButton.disabled) {
        event.preventDefault(); event.stopImmediatePropagation();
        const ok = await savePanel(doc, 2, true);
        if (ok) stepTwoButton.textContent = "入职资料已提交";
      }
    }, true);

    const scheduleSave = () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const active = doc.querySelector<HTMLElement>(".panel.active")?.id;
        savePanel(doc, active === "onboarding" ? 2 : 1).catch(() => setSaveState("自动储存失败"));
      }, 900);
    };
    doc.addEventListener("input", scheduleSave);
    doc.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.type === "file" && !input.classList.contains("pdf-source-input")) {
        Array.from(input.files || []).forEach((file) => uploadFile(input, file));
      } else scheduleSave();
    });

    if (application.stage1_submitted_at) {
      const button = doc.getElementById("previewStep2") as HTMLButtonElement | null;
      if (button) button.textContent = "职位申请已提交";
    }
    if (application.stage2_submitted_at) {
      const button = doc.getElementById("completeOnboarding") as HTMLButtonElement | null;
      if (button) button.textContent = "入职资料已提交";
    }
    if (stage2Open && application.stage1_submitted_at) setTimeout(() => onboardingTab?.click(), 300);
  }

  if (!ready) return <main className="loading-page">正在验证安全连线…</main>;

  return (
    <main className="app-frame-page">
      <header className="server-strip">
        <div>
          <i className="test-dot" aria-hidden="true" />
          <div><b>测试服务器 · 已验证申请人</b><span>{applicantEmail} · {saveState}</span></div>
        </div>
        <div className="strip-actions">
          <button onClick={logout} type="button">退出</button>
        </div>
      </header>
      <iframe ref={frameRef} onLoad={handleFrameLoad} className="form-frame" src="/api/form" title="Application Form" />
    </main>
  );
}

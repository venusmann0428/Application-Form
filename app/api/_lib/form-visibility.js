function removeTab(html, target) {
  const pattern = new RegExp(`\\s*<button class="tab(?: [^"]*)?" data-target="${target}">[\\s\\S]*?<\\/button>`);
  return html.replace(pattern, "");
}

function removePanelsFrom(html, panelId) {
  const panelStart = html.indexOf(`<section class="panel" id="${panelId}">`);
  const mainEnd = html.lastIndexOf("</main>");
  if (panelStart < 0 || mainEnd < 0 || panelStart >= mainEnd) throw new Error(`Unable to isolate ${panelId} panel`);
  return `${html.slice(0, panelStart)}${html.slice(mainEnd)}`;
}

function hidePanel(html, panelId) {
  const opening = `<section class="panel" id="${panelId}">`;
  const hidden = `<section class="panel" id="${panelId}" hidden aria-hidden="true" style="display:none!important">`;
  if (!html.includes(opening)) throw new Error(`Unable to isolate ${panelId} panel`);
  return html.replace(opening, hidden);
}

function lockOnboardingTab(html) {
  const opening = '<button class="tab" data-target="onboarding">';
  const locked = '<button class="tab server-locked" data-target="onboarding" type="button" aria-disabled="true" title="确认录用后由HR开放">';
  if (!html.includes(opening)) throw new Error("Unable to isolate onboarding tab");
  return html
    .replace(opening, locked)
    .replace("<small>接受聘书后开放</small>", "<small>确认录用后由HR开放</small>");
}

export function filterApplicantFormShell(html, allowStageTwo) {
  let filtered = removeTab(html, "hr");
  if (allowStageTwo) return hidePanel(filtered, "hr");
  filtered = lockOnboardingTab(filtered);
  return removePanelsFrom(filtered, "onboarding");
}

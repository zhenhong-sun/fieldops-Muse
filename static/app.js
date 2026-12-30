"use strict";
/* FieldOps Copilot demo UI.
   Talks to same-origin FastAPI endpoints only. All API text is inserted via
   textContent (or escaped before the tiny markdown renderer) — never raw. */

const $ = (id) => document.getElementById(id);

const els = {
  healthBadge: $("health-badge"),
  healthText: $("health-text"),
  healthMeta: $("health-meta"),
  form: $("diagnose-form"),
  symptom: $("symptom"),
  equipment: $("equipment"),
  diagnoseBtn: $("diagnose-btn"),
  diagnoseSpinner: $("diagnose-spinner"),
  formError: $("form-error"),
  examples: $("examples"),
  riskBadge: $("risk-badge"),
  resultsEmpty: $("results-empty"),
  resultsLoading: $("results-loading"),
  resultsError: $("results-error"),
  resultsBody: $("results-body"),
  summary: $("summary"),
  approvalBanner: $("approval-banner"),
  guidanceBox: $("guidance-box"),
  guidanceBody: $("guidance-body"),
  safetyBox: $("safety-box"),
  safetyNotice: $("safety-notice"),
  causes: $("causes"),
  causesEmpty: $("causes-empty"),
  workorderBtn: $("workorder-btn"),
  workorderSpinner: $("workorder-spinner"),
  workorderError: $("workorder-error"),
  workorderEmpty: $("workorder-empty"),
  workorderBody: $("workorder-body"),
  workorderMeta: $("workorder-meta"),
  markdownEn: $("markdown-en"),
  markdownZh: $("markdown-zh"),
  copyEnBtn: $("copy-en-btn"),
  copyZhBtn: $("copy-zh-btn"),
  downloadBtn: $("download-btn"),
  copyFeedback: $("copy-feedback"),
  evalRefreshBtn: $("eval-refresh-btn"),
  evalLoading: $("eval-loading"),
  evalError: $("eval-error"),
  evalBody: $("eval-body"),
  metricTotal: $("metric-total"),
  metricTop1: $("metric-top1"),
  metricTop3: $("metric-top3"),
  metricCitation: $("metric-citation"),
  metricLatency: $("metric-latency"),
  failuresCount: $("failures-count"),
  failuresEmpty: $("failures-empty"),
  failuresWrap: $("failures-wrap"),
  failuresBody: $("failures-body"),
};

let lastWorkOrder = null; // {id, title, priority, equipment, markdown_en, markdown_zh}
let diagnosing = false;
let generatingWorkOrder = false;

/* ── Helpers ─────────────────────────────────────────────────────────── */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function show(node, visible) {
  node.hidden = !visible;
}

/* Accept either 0–1 fractions or 0–100 percentages from the API. */
function toPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const pct = n <= 1 ? n * 100 : n;
  return Math.max(0, Math.min(100, pct));
}

function formatPercent(value) {
  const pct = toPercent(value);
  if (pct === null) return "—";
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

async function fetchJson(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(path, {
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      signal: controller.signal,
      ...options,
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error("Request timed out after 30s. Is the backend still running?");
    }
    throw new Error("Could not reach the backend. Check that the FastAPI service is running, then retry.");
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    /* non-JSON body — handled below */
  }
  if (!response.ok) {
    let detail = "";
    if (data && typeof data.detail === "string") detail = data.detail;
    else if (data && Array.isArray(data.detail) && data.detail[0]) {
      detail = data.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
    } else if (data && typeof data.message === "string") detail = data.message;
    throw new Error(detail || `Request failed (HTTP ${response.status}).`);
  }
  if (data === null) throw new Error("Backend returned an unreadable response.");
  return data;
}

function currentInput() {
  return {
    symptom: els.symptom.value.trim(),
    equipment_id: els.equipment.value || "",
  };
}

function validateSymptom() {
  const { symptom } = currentInput();
  if (symptom.length >= 3) {
    show(els.formError, false);
    return true;
  }
  els.formError.textContent = "Please describe the symptom first (or pick an example below).";
  show(els.formError, true);
  els.symptom.focus();
  return false;
}

/* ── Health ──────────────────────────────────────────────────────────── */

async function loadHealth() {
  try {
    const h = await fetchJson("/api/health");
    const ok = String(h.status || "").toLowerCase() === "ok" || h.status === "healthy";
    els.healthBadge.className = `health-badge ${ok ? "is-ok" : "is-unknown"}`;
    const mode = h.mode ? ` · ${h.mode}` : "";
    const version = h.version ? ` · v${h.version}` : "";
    els.healthText.textContent = `${ok ? "Service online" : h.status || "Service responding"}${mode}${version}`;
    const d = h.data || {};
    const parts = [];
    if (d.io_points !== undefined) parts.push(`${d.io_points} IO points`);
    if (d.manual_sections !== undefined) parts.push(`${d.manual_sections} manual sections`);
    if (d.alarms !== undefined) parts.push(`${d.alarms} alarms`);
    if (d.eval_cases !== undefined) parts.push(`${d.eval_cases} eval cases`);
    if (!parts.length && h.documents_indexed !== undefined) {
      parts.push(`${h.documents_indexed} documents indexed`);
    }
    els.healthMeta.textContent = parts.join(" · ");
  } catch (_) {
    els.healthBadge.className = "health-badge is-down";
    els.healthText.textContent = "Backend unreachable";
    els.healthMeta.textContent = "Start the FastAPI service, then reload.";
  }
}

/* ── Diagnosis ───────────────────────────────────────────────────────── */

const RISK_CLASSES = {
  low: "risk-low",
  normal: "risk-low",
  medium: "risk-medium",
  moderate: "risk-medium",
  caution: "risk-medium",
  high: "risk-high",
  critical: "risk-critical",
  severe: "risk-critical",
  blocked: "risk-critical",
};

function renderEvidenceItem(ev) {
  const li = el("li", "evidence-item");
  const meta = el("div", "evidence-meta");
  if (ev.source_type) meta.appendChild(el("span", "source-type", ev.source_type));
  if (ev.title) meta.appendChild(el("span", "evidence-title", ev.title));
  if (ev.section) meta.appendChild(el("span", "evidence-section", `§ ${ev.section}`));
  const evId = ev.id || ev.doc_id;
  if (evId) meta.appendChild(el("span", "evidence-section", `[${evId}]`));
  li.appendChild(meta);
  const excerpt = ev.excerpt || ev.snippet;
  if (excerpt) li.appendChild(el("p", "evidence-excerpt", `“${excerpt}”`));
  return li;
}

function renderCause(cause, index) {
  const card = el("article", "cause-card");

  const head = el("div", "cause-head");
  head.appendChild(el("span", "rank-badge", cause.rank ?? index + 1));
  head.appendChild(el("h4", "cause-title", cause.cause || "Unnamed cause"));
  const pct = toPercent(cause.confidence);
  if (pct !== null) {
    const conf = el("div", "confidence");
    conf.appendChild(el("span", "confidence-value", formatPercent(cause.confidence)));
    conf.appendChild(el("span", "confidence-label", "confidence"));
    head.appendChild(conf);
  }
  card.appendChild(head);

  if (pct !== null) {
    const bar = el("div", "confidence-bar");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(Math.round(pct)));
    bar.setAttribute("aria-label", `Confidence ${formatPercent(cause.confidence)}`);
    const fill = el("div", "confidence-fill");
    fill.style.width = "0%";
    bar.appendChild(fill);
    card.appendChild(bar);
    requestAnimationFrame(() => { fill.style.width = `${pct}%`; });
  }

  const checks = Array.isArray(cause.checks) ? cause.checks.filter(Boolean) : [];
  if (checks.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, "Safe checks, in order"));
    const list = el("ol", "checks-list");
    checks.forEach((check) => list.appendChild(el("li", null, check)));
    section.appendChild(list);
    card.appendChild(section);
  }

  const tools = Array.isArray(cause.tools) ? cause.tools.filter(Boolean) : [];
  if (tools.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, "Tools / instruments"));
    const wrap = el("div", "tools");
    tools.forEach((tool) => wrap.appendChild(el("span", "tool-tag", tool)));
    section.appendChild(wrap);
    card.appendChild(section);
  }

  const evidence = Array.isArray(cause.evidence) ? cause.evidence : [];
  if (evidence.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, "Evidence & citations"));
    const list = el("ul", "evidence-list");
    evidence.forEach((ev) => list.appendChild(renderEvidenceItem(ev || {})));
    section.appendChild(list);
    card.appendChild(section);
  }

  return card;
}

/* The assigned contract is the primary shape; a few documented aliases
   (ranked_causes, safety{...}) are accepted as fallbacks
   so the UI survives either backend naming. */
function normalizeDiagnosis(data) {
  const safety = data.safety && typeof data.safety === "object" ? data.safety : {};
  const warnings = Array.isArray(safety.warnings) ? safety.warnings.filter(Boolean) : [];
  return {
    summary: data.summary,
    risk_level: data.risk_level || safety.level,
    requires_human_approval:
      data.requires_human_approval ?? safety.requires_human_confirmation ?? data.requires_human_confirmation,
    safety_notice: data.safety_notice || warnings.join(" "),
    professional_guidance: data.professional_guidance || safety.professional_guidance || null,
    causes: data.causes || data.ranked_causes,
    citations: data.citations,
  };
}

function renderDiagnosis(raw) {
  const data = normalizeDiagnosis(raw);
  els.summary.textContent = data.summary || "Diagnosis complete — see ranked causes below.";

  const risk = String(data.risk_level || "").trim().toLowerCase();
  if (risk) {
    els.riskBadge.className = `risk-badge ${RISK_CLASSES[risk] || ""}`.trim();
    els.riskBadge.textContent = `Risk: ${data.risk_level}`;
    show(els.riskBadge, true);
  } else {
    show(els.riskBadge, false);
  }

  show(els.approvalBanner, Boolean(data.requires_human_approval));

  const guidance = data.professional_guidance;
  if (guidance) {
    const sections = [
      ["High-risk actions requested", guidance.triggered_actions],
      ["Prerequisites", guidance.prerequisites_en],
      ["Compliant procedure (per manual)", guidance.compliant_steps_en],
      ["Prohibitions", guidance.prohibitions_en],
      ["Stop / escalate", guidance.escalation_en],
    ];
    const nodes = [];
    for (const [head, items] of sections) {
      const list = (Array.isArray(items) ? items : []).filter(Boolean);
      if (!list.length) continue;
      nodes.push(el("h4", null, head));
      const ul = el("ul");
      list.forEach((item) => ul.appendChild(el("li", null, item)));
      nodes.push(ul);
    }
    els.guidanceBody.replaceChildren(...nodes);
  }
  show(els.guidanceBox, Boolean(guidance));

  els.safetyNotice.textContent = data.safety_notice || "";
  show(els.safetyBox, Boolean(data.safety_notice));

  const causes = Array.isArray(data.causes) ? data.causes : [];
  els.causes.replaceChildren(...causes.map((cause, i) => renderCause(cause || {}, i)));
  show(els.causesEmpty, causes.length === 0);

  /* Surface any top-level citations not already shown under a cause. */
  const shownIds = new Set();
  causes.forEach((c) => (c.evidence || []).forEach((ev) => {
    const id = ev && (ev.id || ev.doc_id);
    if (id) shownIds.add(id);
  }));
  const extra = (Array.isArray(data.citations) ? data.citations : [])
    .filter((c) => c && typeof c === "object" && !shownIds.has(c.id || c.doc_id));
  if (extra.length) {
    const card = el("article", "cause-card");
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, "Additional citations"));
    const list = el("ul", "evidence-list");
    extra.forEach((ev) => list.appendChild(renderEvidenceItem(ev)));
    section.appendChild(list);
    card.appendChild(section);
    els.causes.appendChild(card);
  }

  show(els.resultsEmpty, false);
  show(els.resultsError, false);
  show(els.resultsBody, true);
}

async function runDiagnose() {
  if (diagnosing || !validateSymptom()) return;
  diagnosing = true;
  els.diagnoseBtn.disabled = true;
  els.diagnoseBtn.querySelector(".btn-label").textContent = "Diagnosing…";
  show(els.diagnoseSpinner, true);
  show(els.resultsEmpty, false);
  show(els.resultsError, false);
  show(els.resultsBody, false);
  show(els.riskBadge, false);
  show(els.resultsLoading, true);

  try {
    const data = await fetchJson("/api/diagnose", {
      method: "POST",
      body: JSON.stringify(currentInput()),
    });
    renderDiagnosis(data);
  } catch (err) {
    els.resultsError.textContent = `Diagnosis failed: ${err.message}`;
    show(els.resultsError, true);
    show(els.resultsEmpty, true);
  } finally {
    diagnosing = false;
    els.diagnoseBtn.disabled = false;
    els.diagnoseBtn.querySelector(".btn-label").textContent = "Diagnose";
    show(els.diagnoseSpinner, false);
    show(els.resultsLoading, false);
  }
}

/* ── Work order ──────────────────────────────────────────────────────── */

/* Minimal, safe markdown renderer: input is HTML-escaped first, then a
   small set of block/inline patterns is applied to the escaped text. */
function renderMarkdown(markdown) {
  const lines = escapeHtml(markdown || "").split(/\r?\n/);
  const html = [];
  let listType = null;
  let inCode = false;
  let tableRows = [];

  const inline = (text) => text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

  const closeList = () => { if (listType) { html.push(`</${listType}>`); listType = null; } };
  const flushTable = () => {
    if (!tableRows.length) return;
    const rows = tableRows.filter((r) => !/^\|?[\s:|-]+\|?$/.test(r));
    if (rows.length) {
      html.push("<table>");
      rows.forEach((row, i) => {
        const cells = row.replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
        const tag = i === 0 ? "th" : "td";
        html.push(`<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`);
      });
      html.push("</table>");
    }
    tableRows = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim().startsWith("```")) {
      closeList(); flushTable();
      html.push(inCode ? "</code></pre>" : "<pre><code>");
      inCode = !inCode;
      continue;
    }
    if (inCode) { html.push(`${line}\n`); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) { closeList(); tableRows.push(line.trim()); continue; }
    flushTable();

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = Math.min(heading[1].length, 3);
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { closeList(); html.push("<hr>"); continue; }
    if (/^\s*&gt;\s?/.test(line)) {
      closeList();
      html.push(`<blockquote>${inline(line.replace(/^\s*&gt;\s?/, ""))}</blockquote>`);
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const type = bullet ? "ul" : "ol";
      if (listType !== type) { closeList(); html.push(`<${type}>`); listType = type; }
      const item = (bullet || numbered)[1].replace(/^\[( |x|X)\]\s*/, (m, box) => (box.trim() ? "☑ " : "☐ "));
      html.push(`<li>${inline(item)}</li>`);
      continue;
    }
    closeList();
    if (line.trim()) html.push(`<p>${inline(line.trim())}</p>`);
  }
  closeList(); flushTable();
  if (inCode) html.push("</code></pre>");
  return html.join("\n");
}

/* Primary shape: work_order{markdown_en, markdown_zh}. Fallbacks: top-level
   en/zh strings, or structured findings/steps assembled into markdown. */
function normalizeWorkOrder(data) {
  const wo = data.work_order || {};
  let markdownEn = wo.markdown_en || data.en || data.markdown_en || "";
  let markdownZh = wo.markdown_zh || data.zh || data.markdown_zh || "";
  if (!markdownEn && !markdownZh && (wo.findings || wo.steps || wo.safety_notes)) {
    const lines = [`# ${wo.title || "Work order"}`, ""];
    const addList = (heading, items, ordered) => {
      if (!Array.isArray(items) || !items.length) return;
      lines.push(`## ${heading}`, "");
      items.forEach((item, i) => lines.push(ordered ? `${i + 1}. ${item}` : `- ${item}`));
      lines.push("");
    };
    addList("Findings", wo.findings, false);
    addList("Steps", wo.steps, true);
    addList("Safety notes", wo.safety_notes, false);
    markdownEn = lines.join("\n");
  }
  return {
    id: wo.id,
    title: wo.title,
    priority: wo.priority,
    equipment: wo.equipment || wo.equipment_id,
    markdown_en: markdownEn,
    markdown_zh: markdownZh,
  };
}

function renderWorkOrder(wo) {
  lastWorkOrder = wo;
  const meta = [];
  if (wo.id) meta.push(["Work order", wo.id, "wo-id"]);
  if (wo.title) meta.push(["Title", wo.title]);
  if (wo.priority) meta.push(["Priority", wo.priority]);
  if (wo.equipment) meta.push(["Equipment", wo.equipment]);
  els.workorderMeta.replaceChildren(...meta.map(([label, value, cls]) => {
    const span = el("span");
    span.appendChild(el("strong", null, `${label}: `));
    span.appendChild(el("span", cls || null, value));
    return span;
  }));
  els.markdownEn.innerHTML = renderMarkdown(wo.markdown_en || "_No English version returned._");
  els.markdownZh.innerHTML = renderMarkdown(wo.markdown_zh || "_未返回中文版本。_");
  els.copyFeedback.textContent = "";
  show(els.workorderEmpty, false);
  show(els.workorderError, false);
  show(els.workorderBody, true);
}

async function runWorkOrder() {
  if (generatingWorkOrder || !validateSymptom()) {
    if (!generatingWorkOrder) els.symptom.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  generatingWorkOrder = true;
  els.workorderBtn.disabled = true;
  els.workorderBtn.querySelector(".btn-label").textContent = "Generating…";
  show(els.workorderSpinner, true);
  show(els.workorderError, false);

  try {
    const data = await fetchJson("/api/work-order", {
      method: "POST",
      body: JSON.stringify({ ...currentInput(), language: "both" }),
    });
    if (!data.work_order) throw new Error("Backend response did not include a work_order.");
    renderWorkOrder(normalizeWorkOrder(data));
  } catch (err) {
    els.workorderError.textContent = `Work order failed: ${err.message}`;
    show(els.workorderError, true);
  } finally {
    generatingWorkOrder = false;
    els.workorderBtn.disabled = false;
    els.workorderBtn.querySelector(".btn-label").textContent = "Generate work order";
    show(els.workorderSpinner, false);
  }
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  els.copyFeedback.textContent = `${label} copied ✓`;
  setTimeout(() => { els.copyFeedback.textContent = ""; }, 3000);
}

function downloadWorkOrder() {
  if (!lastWorkOrder) return;
  const parts = [lastWorkOrder.markdown_en || "", lastWorkOrder.markdown_zh || ""]
    .filter(Boolean);
  const blob = new Blob([parts.join("\n\n---\n\n")], { type: "text/markdown;charset=utf-8" });
  const safeId = String(lastWorkOrder.id || "fieldops").replace(/[^\w.-]+/g, "-");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `work-order-${safeId}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/* ── Evaluation ──────────────────────────────────────────────────────── */

function renderEval(data) {
  els.metricTotal.textContent = data.total_cases ?? "—";
  els.metricTop1.textContent = formatPercent(data.top1_accuracy);
  els.metricTop3.textContent = formatPercent(data.top3_accuracy);
  els.metricCitation.textContent = formatPercent(data.citation_hit_rate ?? data.citation_coverage);
  const latency = Number(data.avg_latency_ms ?? data.mean_latency_ms_local ?? data.mean_latency_ms);
  els.metricLatency.textContent = Number.isFinite(latency) ? `${Math.round(latency)} ms` : "—";

  const failures = Array.isArray(data.failures) ? data.failures : [];
  els.failuresCount.textContent = failures.length ? `(${failures.length})` : "";
  els.failuresBody.replaceChildren(...failures.map((f) => {
    const row = document.createElement("tr");
    row.appendChild(el("td", "case-id", f.case_id ?? "—"));
    row.appendChild(el("td", null, f.symptom ?? "—"));
    row.appendChild(el("td", null, f.expected ?? "—"));
    const predicted = Array.isArray(f.predicted_top3) ? f.predicted_top3.join(" · ") : f.predicted_top3;
    row.appendChild(el("td", "predicted", predicted || "—"));
    return row;
  }));
  show(els.failuresEmpty, failures.length === 0);
  show(els.failuresWrap, failures.length > 0);
  show(els.evalBody, true);
}

async function loadEval() {
  els.evalRefreshBtn.disabled = true;
  show(els.evalError, false);
  if (els.evalBody.hidden) show(els.evalLoading, true);
  try {
    const data = await fetchJson("/api/eval/summary");
    if (data && (data.status === "not_run" || data.status === "not_available")) {
      throw new Error("The evaluation suite has not been run yet (backend reports not_run).");
    }
    if (!data || !Number.isFinite(Number(data.total_cases))) {
      throw new Error("Evaluation summary is empty — run the eval suite on the backend first.");
    }
    renderEval(data);
  } catch (err) {
    show(els.evalBody, false);
    els.evalError.textContent =
      `Evaluation results unavailable: ${err.message} ` +
      "No numbers are shown until the backend returns real results.";
    show(els.evalError, true);
  } finally {
    show(els.evalLoading, false);
    els.evalRefreshBtn.disabled = false;
  }
}

/* ── Wiring ──────────────────────────────────────────────────────────── */

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  runDiagnose();
});

els.symptom.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    runDiagnose();
  }
});

els.examples.addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  els.symptom.value = chip.dataset.symptom || "";
  els.equipment.value = chip.dataset.equipment || "";
  show(els.formError, false);
  runDiagnose();
  document.getElementById("results-heading")
    .scrollIntoView({ behavior: "smooth", block: "start" });
});

els.workorderBtn.addEventListener("click", runWorkOrder);
els.copyEnBtn.addEventListener("click", () => {
  if (lastWorkOrder) copyText(lastWorkOrder.markdown_en || "", "English work order");
});
els.copyZhBtn.addEventListener("click", () => {
  if (lastWorkOrder) copyText(lastWorkOrder.markdown_zh || "", "中文工单");
});
els.downloadBtn.addEventListener("click", downloadWorkOrder);
els.evalRefreshBtn.addEventListener("click", loadEval);

loadHealth();
loadEval();

/* ── PLC monitoring panel (simulated PLC) ────────────────────────────── */

const plcEls = {
  startBtn: $("plc-start-btn"),
  status: $("plc-status"),
  scenarios: $("plc-scenarios"),
  operator: $("plc-operator"),
  actions: $("plc-actions"),
  audit: $("plc-audit"),
};

async function plcFetch(path, options) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

function plcRenderActions(actions) {
  plcEls.actions.textContent = "";
  if (!actions.length) {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = "No actions yet. Start the simulator and trigger a fault.";
    plcEls.actions.appendChild(p);
    return;
  }
  for (const action of actions.slice().reverse()) {
    const box = document.createElement("div");
    box.className = "guidance-box";
    const lines = [
      `${action.id} · ${action.equipment} · ${action.alarm_id} · risk ${action.risk_level} · ${action.status}`,
      `Top cause: ${action.top_cause} (${Math.round(action.top_confidence * 100)}%)`,
      `Suggested command: ${action.suggested_command} — ${action.suggested_command_description}`,
      `Work order: ${action.work_order_id} · citations: ${action.citations.join(", ")}`,
    ];
    if (action.confirmed_by) lines.push(`Handled by: ${action.confirmed_by}`);
    for (const line of lines) {
      const p = document.createElement("p");
      p.textContent = line;
      box.appendChild(p);
    }
    if (action.status === "pending_confirmation") {
      for (const [label, verb] of [["Confirm & dispatch 确认下发", "confirm"],
                                   ["Reject 拒绝", "reject"]]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = verb === "confirm" ? "btn btn-primary" : "btn btn-ghost";
        btn.textContent = label;
        btn.addEventListener("click", async () => {
          const operator = plcEls.operator.value.trim();
          if (!operator) {
            plcEls.status.textContent = "Enter operator name first — confirmation is audit-logged by name.";
            return;
          }
          try {
            await plcFetch(`/api/plc/actions/${action.id}/${verb}`, {
              method: "POST", body: JSON.stringify({ operator }),
            });
            await plcRefresh();
          } catch (err) {
            plcEls.status.textContent = `Action failed: ${err.message}`;
          }
        });
        box.appendChild(btn);
      }
    }
    plcEls.actions.appendChild(box);
  }
}

function plcRenderAudit(entries) {
  plcEls.audit.textContent = "";
  if (!entries.length) {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = "No audit entries yet.";
    plcEls.audit.appendChild(p);
    return;
  }
  for (const entry of entries.slice().reverse()) {
    const p = document.createElement("p");
    p.className = "field-hint";
    p.textContent = `${entry.timestamp} · ${entry.event} · ${entry.action_id || ""} · by ${entry.actor || ""} · ${entry.command || ""}`;
    plcEls.audit.appendChild(p);
  }
}

async function plcRefresh() {
  const [status, actions, audit] = await Promise.all([
    plcFetch("/api/plc/status"), plcFetch("/api/plc/actions"), plcFetch("/api/plc/audit"),
  ]);
  plcEls.status.textContent = status.simulator_running
    ? `Simulated PLC running (${status.plc_address}), scenario=${status.scenario}, pending actions=${status.pending_actions}. Read-only monitoring; dispatch only after confirmation.`
    : "Simulator not started.";
  plcRenderActions(actions.actions);
  plcRenderAudit(audit.audit);
}

plcEls.startBtn.addEventListener("click", async () => {
  try {
    await plcFetch("/api/plc/demo/start", { method: "POST", body: "{}" });
    await plcRefresh();
  } catch (err) {
    plcEls.status.textContent = `Start failed: ${err.message}`;
  }
});

plcEls.scenarios.addEventListener("click", async (event) => {
  const chip = event.target.closest("[data-scenario]");
  if (!chip) return;
  try {
    await plcFetch("/api/plc/simulator/scenario", {
      method: "POST", body: JSON.stringify({ name: chip.dataset.scenario }),
    });
    await plcRefresh();
  } catch (err) {
    plcEls.status.textContent = `Scenario failed: ${err.message}`;
  }
});

plcRefresh().catch(() => {});
setInterval(() => plcRefresh().catch(() => {}), 5000);

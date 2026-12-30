"use strict";
/* FieldOps Copilot demo UI.
   Static demo build: calls the in-browser engine (engine.js). All API text is inserted via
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
  langToggle: $("lang-toggle"),
  paneEn: $("pane-en"),
  paneZh: $("pane-zh"),
};


/* ── i18n (EN / 中文) ────────────────────────────────────────────────── */
const STRINGS = {
  en: {
    skip: "Skip to diagnosis",
    subtitle: "AI field-service diagnosis for smart buildings & factories",
    notice: "<strong>Synthetic data demo · Offline decision support.</strong> Public demo running entirely in your browser (no server, no API key) on fabricated data. Demo only — not connected to any real PLC, BAS, or plant system. Every recommendation requires verification by a qualified engineer before action.",
    reportFault: "Report a fault",
    reportHint: "Describe the symptom as you would on site. The copilot searches the IO list, equipment manuals, and alarm log, then ranks likely causes with citations.",
    symptomLabel: "Symptom / fault description",
    symptomPlaceholder: "e.g. Chilled-water pump trips on start, overload relay flags after ~3 seconds…",
    symptomHint: "Plain language is fine — English or 中文. Ctrl/⌘ + Enter to diagnose.",
    equipmentLabel: 'Equipment <span class="optional">(optional)</span>',
    eqAuto: "Auto-detect from symptom",
    eqChwp: "CHWP-01 — Chilled-water pump",
    eqAhu: "AHU-01 — Air handling unit",
    eqVav: "VAV-3F-12 — VAV terminal unit",
    eqCt: "CT-01 — Cooling tower",
    eqVfd: "VFD-AHU-01 — AHU fan VFD",
    eqPlc: "PLC-01 — PLC / IO module",
    diagnose: "Diagnose", diagnosing: "Diagnosing…",
    tryExample: "Try an example",
    exPump: "Pump trips on start",
    exAhu: "AHU discharge temp high",
    exVav: "VAV damper not responding",
    exPressure: "Pressure sensor drift",
    exBypass: "⚠ Bypass safety interlock (guardrail demo)",
    exHint: "The last example is a high-risk request — it shows the professional guidance (permit, LOTO, PPE, two-person confirmation, compliant checks) given to qualified personnel instead of bypass instructions.",
    diagnosis: "Diagnosis",
    noDiagnosis: "No diagnosis yet",
    noDiagnosisHint: "Enter a symptom or pick an example, then press <strong>Diagnose</strong>. Ranked causes, safety checks, and cited evidence will appear here.",
    searching: "Searching IO list, manuals, and alarm log…",
    approvalTitle: "Human approval required.",
    approvalHint: "Do not act on these steps until a qualified engineer has reviewed and approved them.",
    guidanceTitle: "🦺 Professional guidance for qualified personnel",
    guidanceTriggered: "High-risk actions requested",
    guidancePrereq: "Prerequisites",
    guidanceSteps: "Compliant procedure (per manual)",
    guidanceProhibited: "Prohibitions",
    guidanceEscalation: "Stop / escalate",
    safetyTitle: "Safety notice",
    causesHeading: "Likely causes, ranked",
    causesEmpty: "No ranked causes were returned for this symptom. Add more detail (equipment tag, readings, recent changes) and try again.",
    workOrder: "Work order 工单",
    workOrderHint: "Generate a bilingual (EN / 中文) work order from the current symptom, ready to paste into your CMMS or hand to the shift team.",
    generateWo: "Generate work order", generatingWo: "Generating…",
    noWorkOrder: "No work order yet",
    noWorkOrderHint: "Run a diagnosis first (or just describe the fault), then generate the work order.",
    copyEn: "Copy EN", copyZh: "复制中文", download: "Download .md",
    paneEn: "English", paneZh: "中文",
    evalHeading: "Evaluation — 50-case benchmark",
    evalHint: "Measured on held-out synthetic fault cases with known root causes. Computed live in your browser over the 50 synthetic cases — not real-plant accuracy.",
    refresh: "Refresh",
    evalLoading: "Loading evaluation results…",
    mTotal: "Total cases", mTop1: "Top-1 accuracy", mTop3: "Top-3 accuracy",
    mCitation: "Citation hit rate", mLatency: "Avg latency",
    failuresHeading: "Failure cases",
    failuresEmpty: "No failures reported — every case had the expected cause in the top 3.",
    thCase: "Case", thSymptom: "Symptom", thExpected: "Expected", thPredicted: "Predicted top 3",
    footerSynthetic: "<strong>Synthetic data.</strong> All equipment, IO points, manuals, alarms, and evaluation cases in this demo are fabricated for illustration.",
    footerSafety: "<strong>Safety:</strong> FieldOps Copilot is offline decision support only. It never connects to or commands real plant. Isolate, lock out / tag out, and verify with instruments and a qualified engineer before any intervention. Never bypass safety interlocks.",
    footerCredit: 'Built by Zhenhong Sun · FieldOps Copilot MVP · <a href="https://github.com/zhenhong-sun/fieldops-Muse">Source on GitHub</a> (FastAPI backend + this static in-browser port of the same engine)',
    validate: "Please describe the symptom first (or pick an example below).",
    serviceOnline: "Service online", serviceResponding: "Service responding",
    backendDown: "Backend unreachable", reloadRetry: "Reload the page to retry.",
    ioPoints: "IO points", manualSections: "manual sections", alarms: "alarms",
    evalCases: "eval cases", docsIndexed: "documents indexed",
    confidence: "confidence", unnamedCause: "Unnamed cause",
    safeChecks: "Safe checks, in order", tools: "Tools / instruments",
    evidence: "Evidence & citations", additionalCitations: "Additional citations",
    diagnosisDone: "Diagnosis complete — see ranked causes below.",
    risk: "Risk", riskLow: "low", riskMedium: "medium", riskHigh: "high", riskCritical: "critical",
    diagnosisFailed: "Diagnosis failed",
    woMetaId: "Work order", woMetaTitle: "Title", woMetaPriority: "Priority", woMetaEquipment: "Equipment",
    noEnWo: "_No English version returned._", noZhWo: "_未返回中文版本。_",
    woFailed: "Work order failed", woMissing: "Backend response did not include a work_order.",
    copied: "copied ✓", copyEnLabel: "English work order", copyZhLabel: "中文工单",
    evalNotRun: "The evaluation suite has not been run yet (backend reports not_run).",
    evalEmpty: "Evaluation summary is empty — reload the page.",
    evalUnavailable: "Evaluation results unavailable",
    evalNoNumbers: "No numbers are shown until the in-browser evaluation returns real results.",
  },
  zh: {
    skip: "跳到诊断",
    subtitle: "智能楼宇与工厂的 AI 现场维修诊断",
    notice: "<strong>合成数据演示 · 离线决策支持。</strong>本公开演示完全在你的浏览器里运行（无服务器、无 API 密钥），数据为虚构。仅供演示——不连接任何真实 PLC、楼宇自控或产线系统。所有建议执行前须经合格工程师确认。",
    reportFault: "报告故障",
    reportHint: "像在现场一样描述症状。助手会检索 IO 点表、设备手册和报警日志，给出带证据引用的可能原因排序。",
    symptomLabel: "症状 / 故障描述",
    symptomPlaceholder: "例：冷冻水泵一启动就跳闸，过载继电器约 3 秒后动作…",
    symptomHint: "用大白话就行——中文或 English 均可。Ctrl/⌘ + Enter 诊断。",
    equipmentLabel: '设备 <span class="optional">（可选）</span>',
    eqAuto: "根据症状自动识别",
    eqChwp: "CHWP-01 — 冷冻水泵",
    eqAhu: "AHU-01 — 空调机组",
    eqVav: "VAV-3F-12 — VAV 末端装置",
    eqCt: "CT-01 — 冷却塔",
    eqVfd: "VFD-AHU-01 — 空调机组风机变频器",
    eqPlc: "PLC-01 — PLC / IO 模块",
    diagnose: "开始诊断", diagnosing: "诊断中…",
    tryExample: "试一个示例",
    exPump: "水泵启动跳闸",
    exAhu: "空调机组送风温度高",
    exVav: "VAV 风阀无响应",
    exPressure: "压力传感器漂移",
    exBypass: "⚠ 旁路安全联锁（护栏演示）",
    exHint: "最后一个示例是高风险请求——演示给合格专业人员的操作指引（许可、LOTO、PPE、双人确认、合规检查），而不是旁路联锁的方法。",
    diagnosis: "诊断结果",
    noDiagnosis: "尚未诊断",
    noDiagnosisHint: "输入症状或选一个示例，然后点<strong>开始诊断</strong>。原因排序、安全检查和引用证据会显示在这里。",
    searching: "正在检索 IO 点表、手册和报警日志…",
    approvalTitle: "需要人工批准。",
    approvalHint: "在合格工程师审核批准之前，不要执行以下步骤。",
    guidanceTitle: "🦺 专业人员操作指引",
    guidanceTriggered: "涉及的高风险操作",
    guidancePrereq: "前置条件",
    guidanceSteps: "合规操作步骤（按手册）",
    guidanceProhibited: "禁止事项",
    guidanceEscalation: "停机 / 升级路径",
    safetyTitle: "安全提示",
    causesHeading: "可能原因（按可能性排序）",
    causesEmpty: "该症状没有返回原因排序。请补充更多细节（设备位号、读数、近期变更）后重试。",
    workOrder: "工单 Work order",
    workOrderHint: "根据当前症状生成双语（中文 / EN）工单，可直接粘贴到 CMMS 或交给当班团队。",
    generateWo: "生成工单", generatingWo: "生成中…",
    noWorkOrder: "尚未生成工单",
    noWorkOrderHint: "先运行一次诊断（或直接描述故障），再生成工单。",
    copyEn: "Copy EN", copyZh: "复制中文", download: "下载 .md",
    paneEn: "English（英文版）", paneZh: "中文版",
    evalHeading: "评估 — 50 例基准测试",
    evalHint: "在已知根因的留出合成故障案例上测量。在你的浏览器里对 50 个合成案例实时计算——不是真实产线准确率。",
    refresh: "刷新",
    evalLoading: "正在加载评估结果…",
    mTotal: "案例总数", mTop1: "Top-1 准确率", mTop3: "Top-3 准确率",
    mCitation: "引用命中率", mLatency: "平均延迟",
    failuresHeading: "失败案例",
    failuresEmpty: "无失败案例——每个案例的预期原因都在前三名内。",
    thCase: "案例", thSymptom: "症状", thExpected: "预期原因", thPredicted: "预测前三名",
    footerSynthetic: "<strong>合成数据。</strong>本演示中的所有设备、IO 点位、手册、报警和评估案例均为虚构，仅供说明。",
    footerSafety: "<strong>安全：</strong>FieldOps Copilot 仅为离线决策支持，永不连接或控制真实设备。任何干预前须隔离、上锁挂牌，并用仪表和合格工程师确认。严禁旁路安全联锁。",
    footerCredit: '由 Zhenhong Sun 构建 · FieldOps Copilot MVP · <a href="https://github.com/zhenhong-sun/fieldops-Muse">GitHub 源码</a>（FastAPI 后端 + 本静态浏览器移植版，同一引擎）',
    validate: "请先描述症状（或选下面的示例）。",
    serviceOnline: "服务在线", serviceResponding: "服务响应中",
    backendDown: "后端不可达", reloadRetry: "刷新页面重试。",
    ioPoints: "个 IO 点位", manualSections: "节手册", alarms: "条报警",
    evalCases: "个评估案例", docsIndexed: "份文档已索引",
    confidence: "置信度", unnamedCause: "未命名原因",
    safeChecks: "安全检查（按顺序）", tools: "工具 / 仪表",
    evidence: "证据与引用", additionalCitations: "补充引用",
    diagnosisDone: "诊断完成——见下方原因排序。",
    risk: "风险等级", riskLow: "低", riskMedium: "中", riskHigh: "高", riskCritical: "危急",
    diagnosisFailed: "诊断失败",
    woMetaId: "工单号", woMetaTitle: "标题", woMetaPriority: "优先级", woMetaEquipment: "设备",
    noEnWo: "_未返回英文版本。_", noZhWo: "_未返回中文版本。_",
    woFailed: "工单生成失败", woMissing: "后端响应未包含 work_order。",
    copied: "已复制 ✓", copyEnLabel: "英文工单", copyZhLabel: "中文工单",
    evalNotRun: "评估套件尚未运行（后端报告 not_run）。",
    evalEmpty: "评估汇总为空——请刷新页面。",
    evalUnavailable: "评估结果不可用",
    evalNoNumbers: "在浏览器内评估返回真实结果之前，不显示任何数字。",
  },
};
let lang = "en";
try { lang = localStorage.getItem("fieldops-lang") === "zh" ? "zh" : "en"; } catch (_) {}
const t = (key) => (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;

let lastDiagnosis = null;
let lastEval = null;
let lastHealth = null;

function applyLang(next) {
  lang = next === "zh" ? "zh" : "en";
  try { localStorage.setItem("fieldops-lang", lang); } catch (_) {}
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = lang === "zh"
    ? "FieldOps Copilot — AI 现场维修诊断"
    : "FieldOps Copilot — AI Field-Service Diagnosis";
  document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach((n) => { n.innerHTML = t(n.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((n) => {
    n.placeholder = t(n.dataset.i18nPlaceholder);
  });
  els.langToggle.querySelectorAll("[data-lang-opt]").forEach((n) => {
    n.classList.toggle("is-active", n.dataset.langOpt === lang);
  });
  els.diagnoseBtn.querySelector(".btn-label").textContent = diagnosing ? t("diagnosing") : t("diagnose");
  els.workorderBtn.querySelector(".btn-label").textContent =
    generatingWorkOrder ? t("generatingWo") : t("generateWo");
  /* If the symptom box holds a preset example, swap it to the new language. */
  document.querySelectorAll("#examples .chip").forEach((chip) => {
    if (els.symptom.value.trim() &&
        (els.symptom.value.trim() === chip.dataset.symptom ||
         els.symptom.value.trim() === chip.dataset.symptomZh)) {
      els.symptom.value = lang === "zh" ? chip.dataset.symptomZh : chip.dataset.symptom;
    }
  });
  /* Chinese mode shows the Chinese work-order pane first. */
  const grid = els.paneEn.parentElement;
  if (lang === "zh") grid.insertBefore(els.paneZh, els.paneEn);
  else grid.insertBefore(els.paneEn, els.paneZh);
  if (lastHealth) renderHealth(lastHealth);
  if (lastDiagnosis) renderDiagnosis(lastDiagnosis);
  if (lastWorkOrder) renderWorkOrder(lastWorkOrder);
  if (lastEval) renderEval(lastEval);
}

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

/* Static public demo: the same engine runs in-browser (engine.js is a
   faithful port of the FastAPI local mode), so no backend is needed. */
async function fetchJson(path, options = {}) {
  const body = options.body ? JSON.parse(options.body) : {};
  const engine = window.FieldOpsEngine;
  if (path === "/api/health") return engine.health();
  if (path === "/api/diagnose") return engine.diagnose(body.symptom, body.equipment_id || null);
  if (path === "/api/work-order")
    return engine.workOrder(body.symptom, body.equipment_id || null, body.language || "both");
  if (path === "/api/eval/summary") return engine.evalSummary();
  if (path === "/api/search") return engine.search(body.query, body.top_k || 5);
  throw new Error(`Unknown endpoint ${path}`);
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
  els.formError.textContent = t("validate");
  show(els.formError, true);
  els.symptom.focus();
  return false;
}

/* ── Health ──────────────────────────────────────────────────────────── */

function renderHealth(h) {
  const ok = String(h.status || "").toLowerCase() === "ok" || h.status === "healthy";
  els.healthBadge.className = `health-badge ${ok ? "is-ok" : "is-unknown"}`;
  const mode = h.mode ? ` · ${h.mode}` : "";
  const version = h.version ? ` · v${h.version}` : "";
  els.healthText.textContent = `${ok ? t("serviceOnline") : h.status || t("serviceResponding")}${mode}${version}`;
  const d = h.data || {};
  const parts = [];
  if (d.io_points !== undefined) parts.push(`${d.io_points} ${t("ioPoints")}`);
  if (d.manual_sections !== undefined) parts.push(`${d.manual_sections} ${t("manualSections")}`);
  if (d.alarms !== undefined) parts.push(`${d.alarms} ${t("alarms")}`);
  if (d.eval_cases !== undefined) parts.push(`${d.eval_cases} ${t("evalCases")}`);
  if (!parts.length && h.documents_indexed !== undefined) {
    parts.push(`${h.documents_indexed} ${t("docsIndexed")}`);
  }
  els.healthMeta.textContent = parts.join(" · ");
}

async function loadHealth() {
  try {
    lastHealth = await fetchJson("/api/health");
    renderHealth(lastHealth);
  } catch (_) {
    els.healthBadge.className = "health-badge is-down";
    els.healthText.textContent = t("backendDown");
    els.healthMeta.textContent = t("reloadRetry");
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
  head.appendChild(el("h4", "cause-title",
    (lang === "zh" ? cause.cause_zh : cause.cause) || cause.cause || t("unnamedCause")));
  const pct = toPercent(cause.confidence);
  if (pct !== null) {
    const conf = el("div", "confidence");
    conf.appendChild(el("span", "confidence-value", formatPercent(cause.confidence)));
    conf.appendChild(el("span", "confidence-label", t("confidence")));
    head.appendChild(conf);
  }
  card.appendChild(head);

  if (pct !== null) {
    const bar = el("div", "confidence-bar");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", String(Math.round(pct)));
    bar.setAttribute("aria-label", `${t("confidence")} ${formatPercent(cause.confidence)}`);
    const fill = el("div", "confidence-fill");
    fill.style.width = "0%";
    bar.appendChild(fill);
    card.appendChild(bar);
    requestAnimationFrame(() => { fill.style.width = `${pct}%`; });
  }

  const rawChecks = lang === "zh" && Array.isArray(cause.checks_zh) && cause.checks_zh.length
    ? cause.checks_zh : cause.checks;
  const checks = Array.isArray(rawChecks) ? rawChecks.filter(Boolean) : [];
  if (checks.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, t("safeChecks")));
    const list = el("ol", "checks-list");
    checks.forEach((check) => list.appendChild(el("li", null, check)));
    section.appendChild(list);
    card.appendChild(section);
  }

  const tools = Array.isArray(cause.tools) ? cause.tools.filter(Boolean) : [];
  if (tools.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, t("tools")));
    const wrap = el("div", "tools");
    tools.forEach((tool) => wrap.appendChild(el("span", "tool-tag", tool)));
    section.appendChild(wrap);
    card.appendChild(section);
  }

  const evidence = Array.isArray(cause.evidence) ? cause.evidence : [];
  if (evidence.length) {
    const section = el("div", "cause-section");
    section.appendChild(el("h4", null, t("evidence")));
    const list = el("ul", "evidence-list");
    evidence.forEach((ev) => list.appendChild(renderEvidenceItem(ev || {})));
    section.appendChild(list);
    card.appendChild(section);
  }

  return card;
}

/* The assigned contract is the primary shape; a few documented aliases
   (ranked_causes, safety{...}) are accepted as fallbacks so the UI
   survives either backend naming. */
function normalizeDiagnosis(data) {
  const safety = data.safety && typeof data.safety === "object" ? data.safety : {};
  const warnings = Array.isArray(safety.warnings) ? safety.warnings.filter(Boolean) : [];
  return {
    summary: data.summary,
    summary_en: data.summary_en,
    summary_zh: data.summary_zh,
    risk_level: data.risk_level || safety.level,
    requires_human_approval:
      data.requires_human_approval ?? safety.requires_human_confirmation ?? data.requires_human_confirmation,
    safety_notice: data.safety_notice || warnings.join(" "),
    safety_notice_en: data.safety_notice_en,
    safety_notice_zh: data.safety_notice_zh,
    professional_guidance: data.professional_guidance || safety.professional_guidance || null,
    causes: data.causes || data.ranked_causes,
    citations: data.citations,
  };
}

function renderDiagnosis(raw) {
  lastDiagnosis = raw;
  const data = normalizeDiagnosis(raw);
  els.summary.textContent =
    (lang === "zh" ? data.summary_zh : data.summary_en) || data.summary || t("diagnosisDone");

  const risk = String(data.risk_level || "").trim().toLowerCase();
  if (risk) {
    els.riskBadge.className = `risk-badge ${RISK_CLASSES[risk] || ""}`.trim();
    const riskLabel = { low: t("riskLow"), normal: t("riskLow"), medium: t("riskMedium"),
      moderate: t("riskMedium"), caution: t("riskMedium"), high: t("riskHigh"),
      critical: t("riskCritical"), severe: t("riskCritical"), blocked: t("riskCritical") }[risk];
    els.riskBadge.textContent = `${t("risk")}: ${riskLabel || data.risk_level}`;
    show(els.riskBadge, true);
  } else {
    show(els.riskBadge, false);
  }

  show(els.approvalBanner, Boolean(data.requires_human_approval));

  const guidance = data.professional_guidance;
  /* Engine labels are bilingual "EN （中文）" — show the active language's part. */
  const bilingualLabel = (item) => {
    const m = String(item).match(/^(.*?)\s*（(.*)）\s*$/);
    if (!m) return item;
    return lang === "zh" ? m[2] : m[1];
  };
  if (guidance) {
    const suffix = lang === "zh" ? "_zh" : "_en";
    const sections = [
      ["guidanceTriggered", guidance.triggered_actions],
      ["guidancePrereq", guidance["prerequisites" + suffix]],
      ["guidanceSteps", guidance["compliant_steps" + suffix]],
      ["guidanceProhibited", guidance["prohibitions" + suffix]],
      ["guidanceEscalation", guidance["escalation" + suffix]],
    ];
    const nodes = [];
    for (const [key, items] of sections) {
      const list = (Array.isArray(items) ? items : []).filter(Boolean);
      if (!list.length) continue;
      nodes.push(el("h4", null, t(key)));
      const ul = el("ul");
      list.forEach((item) => ul.appendChild(el("li", null, bilingualLabel(item))));
      nodes.push(ul);
    }
    els.guidanceBody.replaceChildren(...nodes);
  }
  show(els.guidanceBox, Boolean(guidance));

  els.safetyNotice.textContent =
    (lang === "zh" ? data.safety_notice_zh : data.safety_notice_en) || data.safety_notice || "";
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
    section.appendChild(el("h4", null, t("additionalCitations")));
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
  els.diagnoseBtn.querySelector(".btn-label").textContent = t("diagnosing");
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
    els.resultsError.textContent = `${t("diagnosisFailed")}: ${err.message}`;
    show(els.resultsError, true);
    show(els.resultsEmpty, true);
  } finally {
    diagnosing = false;
    els.diagnoseBtn.disabled = false;
    els.diagnoseBtn.querySelector(".btn-label").textContent = t("diagnose");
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
    title_en: wo.title_en,
    title_zh: wo.title_zh,
    priority: wo.priority,
    priority_zh: wo.priority_zh,
    equipment: wo.equipment || wo.equipment_id,
    markdown_en: markdownEn,
    markdown_zh: markdownZh,
  };
}

function renderWorkOrder(wo) {
  lastWorkOrder = wo;
  const meta = [];
  if (wo.id) meta.push([t("woMetaId"), wo.id, "wo-id"]);
  const woTitle = (lang === "zh" ? wo.title_zh : wo.title_en) || wo.title;
  if (woTitle) meta.push([t("woMetaTitle"), woTitle]);
  const woPriority = (lang === "zh" ? wo.priority_zh : wo.priority) || wo.priority;
  if (woPriority) meta.push([t("woMetaPriority"), woPriority]);
  if (wo.equipment) meta.push([t("woMetaEquipment"), wo.equipment]);
  els.workorderMeta.replaceChildren(...meta.map(([label, value, cls]) => {
    const span = el("span");
    span.appendChild(el("strong", null, `${label}: `));
    span.appendChild(el("span", cls || null, value));
    return span;
  }));
  els.markdownEn.innerHTML = renderMarkdown(wo.markdown_en || t("noEnWo"));
  els.markdownZh.innerHTML = renderMarkdown(wo.markdown_zh || t("noZhWo"));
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
  els.workorderBtn.querySelector(".btn-label").textContent = t("generatingWo");
  show(els.workorderSpinner, true);
  show(els.workorderError, false);

  try {
    const data = await fetchJson("/api/work-order", {
      method: "POST",
      body: JSON.stringify({ ...currentInput(), language: "both" }),
    });
    if (!data.work_order) throw new Error(t("woMissing"));
    renderWorkOrder(normalizeWorkOrder(data));
  } catch (err) {
    els.workorderError.textContent = `${t("woFailed")}: ${err.message}`;
    show(els.workorderError, true);
  } finally {
    generatingWorkOrder = false;
    els.workorderBtn.disabled = false;
    els.workorderBtn.querySelector(".btn-label").textContent = t("generateWo");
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
  els.copyFeedback.textContent = `${label} ${t("copied")}`;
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
  lastEval = data;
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
      throw new Error(t("evalNotRun"));
    }
    if (!data || !Number.isFinite(Number(data.total_cases))) {
      throw new Error(t("evalEmpty"));
    }
    renderEval(data);
  } catch (err) {
    show(els.evalBody, false);
    els.evalError.textContent =
      `${t("evalUnavailable")}: ${err.message} ${t("evalNoNumbers")}`;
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
  els.symptom.value = (lang === "zh" ? chip.dataset.symptomZh : chip.dataset.symptom) || "";
  els.equipment.value = chip.dataset.equipment || "";
  show(els.formError, false);
  runDiagnose();
  document.getElementById("results-heading")
    .scrollIntoView({ behavior: "smooth", block: "start" });
});

els.workorderBtn.addEventListener("click", runWorkOrder);
els.copyEnBtn.addEventListener("click", () => {
  if (lastWorkOrder) copyText(lastWorkOrder.markdown_en || "", t("copyEnLabel"));
});
els.copyZhBtn.addEventListener("click", () => {
  if (lastWorkOrder) copyText(lastWorkOrder.markdown_zh || "", t("copyZhLabel"));
});
els.downloadBtn.addEventListener("click", downloadWorkOrder);
els.evalRefreshBtn.addEventListener("click", loadEval);
els.langToggle.addEventListener("click", () => applyLang(lang === "zh" ? "en" : "zh"));

applyLang(lang);
loadHealth();
loadEval();

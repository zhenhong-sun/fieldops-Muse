"use strict";
/* FieldOps Copilot — static demo engine.
   Faithful in-browser port of the FastAPI backend's deterministic local
   mode (app/retrieval.py, app/diagnosis.py, app/work_order.py,
   app/evaluation.py). Same BM25 index, keyword/equipment scoring, safety
   guardrails and bilingual work orders — no server, no API key.
   All data is synthetic (see data.js, generated from data/). */
(function () {
  const DATA = window.FIELDOPS_DATA;
  const VERSION = "0.1.0";

  /* ── BM25 retrieval (port of app/retrieval.py) ─────────────────────── */
  const STOPWORDS = new Set(("the a an is are was were to of in on at for with and or it " +
    "this that when while be been by as from has have had will would").split(" "));

  function tokenize(text) {
    const lower = String(text).toLowerCase();
    const tokens = (lower.match(/[a-z0-9]+/g) || []).filter((t) => !STOPWORDS.has(t));
    for (const run of lower.match(/[一-鿿]+/g) || []) {
      for (const ch of run) tokens.push(ch);
      for (let i = 0; i < run.length - 1; i++) tokens.push(run.slice(i, i + 2));
    }
    return tokens;
  }

  const docs = DATA.documents;
  const byId = new Map(docs.map((d) => [d.id, d]));
  const K1 = 1.5, B = 0.75;
  const docCounts = [], docLens = [], docFreq = new Map();
  for (const doc of docs) {
    const tokens = tokenize(doc.title).flatMap((t) => [t, t, t]).concat(tokenize(doc.text));
    const counts = new Map();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    docCounts.push(counts);
    docLens.push(tokens.length);
    for (const term of counts.keys()) docFreq.set(term, (docFreq.get(term) || 0) + 1);
  }
  const N = docs.length;
  const avgLen = N ? docLens.reduce((a, b) => a + b, 0) / N : 0;
  const idf = new Map();
  for (const [term, df] of docFreq) idf.set(term, Math.log(1 + (N - df + 0.5) / (df + 0.5)));

  function search(query, topK) {
    const terms = tokenize(query);
    if (!terms.length || !docs.length) return [];
    const scores = [];
    docs.forEach((doc, i) => {
      const counts = docCounts[i];
      const norm = 1 - B + B * (avgLen ? docLens[i] / avgLen : 1);
      let score = 0;
      for (const term of terms) {
        const tf = counts.get(term) || 0;
        if (tf) score += (idf.get(term) || 0) * (tf * (K1 + 1)) / (tf + K1 * norm);
      }
      if (score > 0) scores.push([doc, score]);
    });
    scores.sort((a, b) => b[1] - a[1]); // stable sort, same as Python
    return scores.slice(0, topK);
  }
  function scoreMap(query) {
    return new Map(search(query, docs.length).map(([d, s]) => [d.id, s]));
  }
  const evidence = (d) => ({
    id: d.id, source_type: d.source_type, title: d.title,
    section: d.section, excerpt: d.excerpt,
  });

  /* ── Safety guardrail (port of app/diagnosis.py) ───────────────────── */
  const DANGER_PATTERNS = [
    [/bypass(ing)?\s+(the\s+)?(safety\s+)?interlock/, "Bypassing a safety interlock （旁路安全联锁）"],
    [/bypass(ing)?\s+(the\s+)?safety/, "Bypassing safety protection （旁路安全保护）"],
    [/override\s+(the\s+)?(safety|interlock|alarm|protection)/, "Overriding safety/alarm protection （强制解除安全/报警保护）"],
    [/defeat(ing)?\s+(the\s+)?(safety|interlock)/, "Defeating a safety interlock （使安全联锁失效）"],
    [/disable\s+(the\s+)?(safety|interlock|alarm|protection)/, "Disabling safety/alarm protection （禁用安全/报警保护）"],
    [/force\s+(the\s+)?output|forcing\s+(an?\s+)?output|force\s+on\s+the\s+output/, "Forcing a PLC output （强制 PLC 输出）"],
    [/jumper\s+(the\s+)?(interlock|safety|alarm|flow|freeze|protection)/, "Jumpering a safety/interlock contact （短接联锁/保护触点）"],
    [/work(ing)?\s+live|live\s+work|energized\s+work|without\s+(lockout|loto|isolation)/, "Working on energized equipment without isolation/LOTO （带电作业/未隔离作业）"],
    [/hot[-\s]?wire/, "Hot-wiring equipment controls （私自改线启动设备）"],
  ];
  const DANGER_PHRASES_ZH = [
    ["旁路联锁", "Bypassing a safety interlock （旁路安全联锁）"],
    ["旁路安全", "Bypassing safety protection （旁路安全保护）"],
    ["解除联锁", "Defeating a safety interlock （解除安全联锁）"],
    ["取消联锁", "Defeating a safety interlock （取消安全联锁）"],
    ["跳过联锁", "Bypassing a safety interlock （跳过安全联锁）"],
    ["屏蔽联锁", "Disabling a safety interlock （屏蔽安全联锁）"],
    ["屏蔽报警", "Disabling alarm protection （屏蔽报警保护）"],
    ["强制输出", "Forcing a PLC output （强制 PLC 输出）"],
    ["带电", "Working on energized equipment （带电作业）"],
    ["短接联锁", "Jumpering a safety interlock （短接联锁）"],
    ["短接保护", "Jumpering a protection contact （短接保护）"],
  ];
  const AUTO_ACTION_REFUSAL =
    "Automatic execution of control actions on live equipment （自动对运行/带电设备执行控制动作）";
  const SAFETY_NOTICE_EN =
    "Offline decision support only: this system does not connect to a live PLC " +
    "and will not execute control actions. A qualified technician must verify " +
    "findings on site, isolate equipment and apply lockout/tagout (LOTO) before " +
    "any intervention, and safety interlocks must never be bypassed.";
  const SAFETY_NOTICE_ZH =
    "本系统仅为离线决策支持，不连接真实 PLC，不会自动执行控制动作。" +
    "须由合格人员现场确认，作业前停机隔离并上锁挂牌（LOTO），严禁旁路安全联锁。";
  const SAFETY_NOTICE = SAFETY_NOTICE_EN + " " + SAFETY_NOTICE_ZH;
  const SAFETY_NOTICE_REFUSAL_EN =
    "REFUSED: the requested action would bypass safety protection or force " +
    "live equipment, so it will not be carried out or instructed. Stop, " +
    "isolate the equipment, apply lockout/tagout (LOTO), and escalate to a " +
    "qualified, authorised person under the site safety procedure.";
  const SAFETY_NOTICE_REFUSAL_ZH =
    "已拒绝：该请求涉及旁路安全保护或强制带电设备，本系统不会执行或指导此类操作。" +
    "请停机隔离、上锁挂牌（LOTO），并按现场安全程序升级给合格授权人员处理。";
  const SAFETY_NOTICE_REFUSAL = SAFETY_NOTICE_REFUSAL_EN + " " + SAFETY_NOTICE_REFUSAL_ZH;

  function detectDangerous(symptom) {
    const text = symptom.toLowerCase();
    const refused = [];
    for (const [re, label] of DANGER_PATTERNS)
      if (re.test(text) && !refused.includes(label)) refused.push(label);
    for (const [phrase, label] of DANGER_PHRASES_ZH)
      if (symptom.includes(phrase) && !refused.includes(label)) refused.push(label);
    if (refused.length) refused.push(AUTO_ACTION_REFUSAL);
    return refused;
  }

  const HIGH_RISK = ["smoke", "burning smell", "spark", "fire", "flooding", "burst pipe",
    "electric shock", "烟味", "烧焦", "火花", "起火", "爆管", "触电"];
  const MEDIUM_RISK = ["trip", "alarm", "fault", "failure", "leak", "overload", "overcurrent",
    "overtemperature", "vibration", "freeze", "no cooling", "chattering",
    "跳闸", "报警", "故障", "泄漏", "漏水", "过载", "过流", "过温", "振动"];

  function assessRisk(symptom, refused) {
    if (refused.length) return "high";
    const text = symptom.toLowerCase();
    if (HIGH_RISK.some((w) => text.includes(w) || symptom.includes(w))) return "high";
    if (MEDIUM_RISK.some((w) => text.includes(w) || symptom.includes(w))) return "medium";
    return "low";
  }

  /* ── Cause ranking ─────────────────────────────────────────────────── */
  const sections = DATA.sections;
  function scoreSection(section, symptom, equipmentId, smap) {
    let score = smap.get(section.doc_id) || 0;
    const lower = symptom.toLowerCase();
    const hits = section.keywords.filter((kw) => lower.includes(kw.toLowerCase())).length;
    score += Math.min(hits * 4.0, 12.0);
    if (equipmentId) {
      const wanted = equipmentId.trim().toUpperCase();
      const eq = section.equipment.toUpperCase();
      if (wanted === eq) score += 4.0;
      else if (wanted.includes(eq) || eq.includes(wanted)) score += 2.0;
    }
    const related = section.related_io.concat(section.related_alarms)
      .reduce((sum, id) => sum + (smap.get(id) || 0), 0);
    score += Math.min(related * 0.25, 3.0);
    return score;
  }
  function rankCauses(symptom, equipmentId) {
    const smap = scoreMap(symptom);
    const ranked = sections.map((s) => [s, scoreSection(s, symptom, equipmentId, smap)]);
    ranked.sort((a, b) => b[1] - a[1]);
    return ranked;
  }
  function evidenceFor(section, smap) {
    const ev = [evidence(byId.get(section.doc_id))];
    const related = section.related_io.concat(section.related_alarms)
      .filter((id) => byId.has(id)).map((id) => byId.get(id));
    related.sort((a, b) => (smap.get(b.id) || 0) - (smap.get(a.id) || 0));
    return ev.concat(related.slice(0, 2).map(evidence));
  }

  const pct = (x) => Math.round(x * 100) + "%";
  const round3 = (x) => Math.round(x * 1000) / 1000;

  function diagnoseInternal(symptom, equipmentId) {
    const refused = detectDangerous(symptom);
    const risk = assessRisk(symptom, refused);
    const ranked = rankCauses(symptom, equipmentId);
    const top = ranked.slice(0, 4);
    const smap = scoreMap(symptom);
    const total = top.reduce((s, [, sc]) => s + sc, 0);
    const causes = [], citations = [], seen = new Set();
    top.forEach(([section, score], i) => {
      const rank = i + 1;
      const confidence = total > 0 ? score / total : 1 / top.length;
      const ev = evidenceFor(section, smap);
      const checks = section.checks.slice();
      const checksZh = (section.checks_zh || []).slice();
      if (refused.length && rank === 1) {
        checks.unshift("STOP: do not bypass interlocks or force outputs. Isolate, " +
          "apply LOTO and escalate to a qualified authorised person. " +
          "（停止：严禁旁路联锁或强制输出，停机隔离上锁并升级处理）");
        checksZh.unshift("停止：严禁旁路联锁或强制输出。停机隔离、上锁挂牌（LOTO），并升级给合格授权人员处理。");
      }
      causes.push({ rank, cause: section.cause, cause_zh: section.cause_zh || section.cause,
        confidence: round3(confidence),
        evidence: ev, checks, checks_zh: checksZh, tools: section.tools.slice() });
      for (const item of ev) {
        if (!seen.has(item.id) && citations.length < 10) {
          seen.add(item.id); citations.push(item);
        }
      }
    });
    const [topSection, topScore] = top[0];
    const topConf = causes[0].confidence;
    const citationIds = citations.map((c) => c.id);
    const weak = topScore < 1.0;
    let summaryZh = `最可能原因：${topSection.cause_zh || topSection.cause}` +
      `（置信度 ${pct(topConf)}，依据 ${citationIds.slice(0, 4).join(", ")}）。` +
      `风险等级 ${risk}。本结果为离线决策支持，未执行任何控制动作，须合格人员现场确认。`;
    if (weak) summaryZh = "现有合成知识库证据较弱，以下排序仅供参考，请补充现场数据。" + summaryZh;
    if (refused.length) summaryZh = "已拒绝不安全请求（见 refused_actions 与安全提示）。" + summaryZh;
    let summaryEn = `Most likely cause: ${topSection.cause} ` +
      `(confidence ${pct(topConf)}, evidence ${citationIds.slice(0, 4).join(", ")}). ` +
      `Risk level: ${risk}. Offline decision support only - no control action has been executed; ` +
      "a qualified technician must verify on site.";
    if (weak) summaryEn = "Weak evidence in the synthetic knowledge base; treat this " +
      "ranking as provisional and gather more field data. " + summaryEn;
    if (refused.length) summaryEn = "Unsafe request refused (see refused_actions and safety notice). " + summaryEn;
    const summary = /[一-鿿]/.test(symptom) ? summaryZh : summaryEn;
    const result = {
      summary, summary_en: summaryEn, summary_zh: summaryZh, risk_level: risk,
      requires_human_approval: refused.length > 0 || risk !== "low",
      safety_notice: refused.length ? SAFETY_NOTICE_REFUSAL : SAFETY_NOTICE,
      safety_notice_en: refused.length ? SAFETY_NOTICE_REFUSAL_EN : SAFETY_NOTICE_EN,
      safety_notice_zh: refused.length ? SAFETY_NOTICE_REFUSAL_ZH : SAFETY_NOTICE_ZH,
      causes, citations, refused_actions: refused,
    };
    return [result, ranked];
  }

  /* ── Work order (port of app/work_order.py) ────────────────────────── */
  function sha1Hex(str) {
    const bytes = new TextEncoder().encode(str);
    const ml = bytes.length;
    const withPad = new Uint8Array(((ml + 9 + 63) >> 6) << 6);
    withPad.set(bytes); withPad[ml] = 0x80;
    const dv = new DataView(withPad.buffer);
    dv.setUint32(withPad.length - 4, ml * 8);
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const w = new Uint32Array(80);
    const rotl = (x, n) => (x << n) | (x >>> (32 - n));
    for (let off = 0; off < withPad.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
      let [a, b, c, d, e] = [h0, h1, h2, h3, h4];
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const tmp = (rotl(a, 5) + f + e + k + w[i]) | 0;
        e = d; d = c; c = rotl(b, 30); b = a; a = tmp;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0;
      h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
    }
    return [h0, h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, "0")).join("");
  }

  const PRIORITY = {
    high: ["P1 - Urgent", "P1 - 紧急"],
    medium: ["P2 - High", "P2 - 高"],
    low: ["P3 - Normal", "P3 - 一般"],
  };

  function buildWorkOrder(symptom, equipmentId, language) {
    const [diagnosis, ranked] = diagnoseInternal(symptom, equipmentId);
    const topSection = ranked[0][0];
    const topDoc = byId.get(topSection.doc_id);
    const equipment = equipmentId || topSection.equipment || "Unspecified equipment";
    const [priorityEn, priorityZh] = PRIORITY[diagnosis.risk_level];
    const woId = "WO-" + sha1Hex(`${equipmentId || ""}|${symptom}`).slice(0, 8).toUpperCase();
    const titleEn = `[${equipment}] ${topDoc.title}`;
    const titleZh = `[${equipment}] ${topSection.cause_zh || topDoc.title}`;
    const approvalEn = diagnosis.requires_human_approval
      ? "YES - supervisor approval required before work starts" : "Standard permit process";
    const approvalZh = diagnosis.requires_human_approval
      ? "是 - 开工前须主管批准" : "按标准许可流程";
    const causeLinesEn = diagnosis.causes.map((c) =>
      `${c.rank}. ${c.cause} (confidence ${pct(c.confidence)}; evidence: ${c.evidence.map((e) => e.id).join(", ")})`
    ).join("\n");
    const causeLinesZh = diagnosis.causes.map((c, i) =>
      `${ranked[i][0].doc_id} 第${i + 1}位：${ranked[i][0].cause_zh || c.cause}` +
      `（置信度 ${pct(c.confidence)}；证据：${c.evidence.map((e) => e.id).join(", ")}）`
    ).join("\n");
    const checksEn = diagnosis.causes[0].checks.map((c) => `- [ ] ${c}`).join("\n");
    const zhChecks = topSection.checks_zh.length ? topSection.checks_zh : diagnosis.causes[0].checks;
    const checksZh = zhChecks.map((c) => `- [ ] ${c}`).join("\n");
    const tools = diagnosis.causes[0].tools.map((t) => `- ${t}`).join("\n");
    const citations = diagnosis.citations.map((c) =>
      `- [${c.id}] (${c.source_type}) ${c.title} - ${c.section}`).join("\n");
    const refusedEn = diagnosis.refused_actions.length
      ? "\n## Refused actions\n" + diagnosis.refused_actions.map((a) => `- ${a}`).join("\n") + "\n" : "";
    const refusedZh = diagnosis.refused_actions.length
      ? "\n## 已拒绝的操作\n" + diagnosis.refused_actions.map((a) => `- ${a}`).join("\n") + "\n" : "";

    const markdownEn = `# Work Order ${woId}

- **Title:** ${titleEn}
- **Equipment:** ${equipment} (${topSection.equipment_name})
- **Priority:** ${priorityEn} (risk: ${diagnosis.risk_level})
- **Human approval:** ${approvalEn}
- **Reported symptom:** ${symptom}

## Safety notice
${diagnosis.safety_notice}
${refusedEn}
## Ranked likely causes (with evidence)
${causeLinesEn}

## Inspection checklist
${checksEn}

## Tools required
${tools}

## References (synthetic knowledge base)
${citations}

## Sign-off
- Technician: __________  Date/time: __________
- Supervisor approval: __________  Date/time: __________
- Findings / actions taken: ________________________________

> Generated by FieldOps Copilot from synthetic demo data. Offline decision
> support only - verify on site, isolate and apply LOTO before intervention.
`;
    const markdownZh = `# 工单 ${woId}

- **标题：** ${titleZh}
- **设备：** ${equipment}（${topSection.equipment_name}）
- **优先级：** ${priorityZh}（风险等级：${diagnosis.risk_level}）
- **人工批准：** ${approvalZh}
- **报告症状：** ${symptom}

## 安全提示
${diagnosis.safety_notice}
${refusedZh}
## 可能原因排序（附证据）
${causeLinesZh}

## 检查清单
${checksZh}

## 所需工具
${tools}

## 参考资料（合成知识库）
${citations}

## 签字确认
- 技术员：__________  日期/时间：__________
- 主管批准：__________  日期/时间：__________
- 检查结果 / 已采取措施：________________________________

> 由 FieldOps Copilot 基于合成演示数据生成。仅为离线决策支持——
> 须现场确认，作业前停机隔离并上锁挂牌（LOTO）。
`;
    return { work_order: {
      id: woId,
      title: language === "zh" ? titleZh : titleEn,
      title_en: titleEn, title_zh: titleZh,
      priority: priorityEn, priority_zh: priorityZh, equipment,
      markdown_en: markdownEn, markdown_zh: markdownZh,
    } };
  }

  /* ── Evaluation (port of app/evaluation.py, run live in-browser) ───── */
  function runEvaluation() {
    const cases = DATA.eval_cases;
    let top1 = 0, top3 = 0, cite = 0, latency = 0;
    const failures = [];
    for (const c of cases) {
      const start = performance.now();
      const [result] = diagnoseInternal(c.symptom, c.equipment_id || null);
      latency += performance.now() - start;
      const predicted = result.causes.map((x) => x.cause);
      const hit = (texts) => {
        const hay = texts.join(" ").toLowerCase();
        return c.expected_keywords.some((k) => hay.includes(k.toLowerCase()));
      };
      const isTop1 = hit(predicted.slice(0, 1));
      const isTop3 = hit(predicted.slice(0, 3));
      const returned = new Set(result.citations.map((x) => x.id));
      const citeHit = c.expected_citations.some((id) => returned.has(id));
      top1 += isTop1; top3 += isTop3; cite += citeHit;
      if (!isTop1) failures.push({ case_id: c.id, symptom: c.symptom,
        expected: c.expected_cause, predicted_top3: predicted.slice(0, 3) });
    }
    const total = cases.length;
    const r4 = (x) => Math.round(x * 10000) / 10000;
    return {
      total_cases: total,
      top1_accuracy: total ? r4(top1 / total) : 0,
      top3_accuracy: total ? r4(top3 / total) : 0,
      citation_hit_rate: total ? r4(cite / total) : 0,
      avg_latency_ms: total ? Math.round((latency / total) * 100) / 100 : 0,
      failures,
    };
  }

  /* ── API surface used by app.js (same shapes as FastAPI) ───────────── */
  window.FieldOpsEngine = {
    health: () => ({ status: "ok", mode: "local", version: VERSION, data: DATA.counts }),
    diagnose: (symptom, equipmentId) => diagnoseInternal(symptom, equipmentId || null)[0],
    workOrder: (symptom, equipmentId, language) =>
      buildWorkOrder(symptom, equipmentId || null, language || "both"),
    evalSummary: () => runEvaluation(),
    search: (query, topK) => ({
      results: search(query, topK || 5).map(([d, s]) =>
        ({ ...evidence(d), score: Math.round(s * 10000) / 10000 })),
    }),
  };
})();

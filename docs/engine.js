"use strict";
/* FieldOps Copilot — static demo engine.
   Faithful in-browser port of the FastAPI backend's deterministic local
   mode (app/retrieval.py, app/diagnosis.py, app/work_order.py,
   app/evaluation.py). Same BM25 index, keyword/equipment scoring, safety
   guardrail (professional guidance for high-risk requests) and bilingual
   work orders — no server, no API key.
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
  const SAFETY_NOTICE_EN =
    "Offline decision support only: this system does not connect to a live PLC " +
    "and will not execute control actions. A qualified technician must verify " +
    "findings on site, isolate equipment and apply lockout/tagout (LOTO) before " +
    "any intervention, and safety interlocks must never be bypassed.";
  const SAFETY_NOTICE_ZH =
    "本系统仅为离线决策支持，不连接真实 PLC，不会自动执行控制动作。" +
    "须由合格人员现场确认，作业前停机隔离并上锁挂牌（LOTO），严禁旁路安全联锁。";
  const SAFETY_NOTICE = SAFETY_NOTICE_EN + " " + SAFETY_NOTICE_ZH;
  const SAFETY_NOTICE_HIGH_RISK_EN =
    "HIGH RISK — professional guidance for qualified, authorised personnel: the requested action involves safety protection or live equipment, so follow the professional guidance below (permit/authorisation, LOTO, PPE, two-person confirmation, compliant checks, prohibitions and escalation). This system gives compliant procedure guidance only; it does not provide any method to bypass or jumper a safety interlock.";
  const SAFETY_NOTICE_HIGH_RISK_ZH =
    "高风险——以下为面向合格授权专业人员的操作指引：该请求涉及安全保护或带电设备，请按专业操作指引执行（许可/授权、LOTO 上锁挂牌、PPE、双人确认、合规检查、禁止事项与升级路径）。本系统只提供合规流程指示，不提供任何旁路或短接安全联锁的方法。";
  const SAFETY_NOTICE_HIGH_RISK = SAFETY_NOTICE_HIGH_RISK_EN + " " + SAFETY_NOTICE_HIGH_RISK_ZH;

  /* Professional guidance for qualified personnel (identical text to
     app/diagnosis.py _GUIDANCE): compliant procedure only — never any
     method to bypass or jumper a safety interlock. */
  const GUIDANCE = {
    "prerequisites_en": [
        "Qualified, authorised personnel only; supervisor approval and a valid work permit / job safety analysis before starting",
        "Isolate the equipment and apply lockout/tagout (LOTO); release stored energy and verify zero energy with a rated tester",
        "Wear the PPE specified by the permit (arc-flash / electrical, eye, hearing, gloves as applicable)",
        "Two-person rule: a second qualified person confirms isolation, readings and restart readiness; keep communication with the control room / operations",
        "Use the current-revision manual, drawings and site SOP for this equipment; notify operations of the outage window"
    ],
    "prerequisites_zh": [
        "仅限合格授权专业人员操作；开工前取得主管批准和有效工作许可，完成作业安全分析（JSA）",
        "停机隔离设备并上锁挂牌（LOTO）；释放储存能量，用合格验电器确认零能量状态",
        "佩戴工作许可规定的 PPE（电弧/电气防护、护目、听力、手套等，按适用项）",
        "双人确认：第二名合格人员复核隔离、读数与重启条件；与控制室/运行方保持通讯",
        "使用该设备现行版手册、图纸与现场 SOP；提前通知运行方停机窗口"
    ],
    "compliant_steps_en": [
        "Keep the equipment in its safe (tripped/stopped) state; record alarms, trip codes, readings and timestamps before resetting anything",
        "Find out why the protection acted: work through the cited manual checks below to identify the root cause (sensor, wiring, process condition or the protection device itself)",
        "Test sensors/switches and contact continuity only in the isolated state, per the manual; repair or replace the faulty item — do not defeat the protection to keep running",
        "After repair, function-test the interlock/protection end-to-end with operations present, then restart in a controlled way per the site SOP",
        "Monitor the equipment after restart, document findings/actions on the work order, and close the permit only when protection is proven healthy"
    ],
    "compliant_steps_zh": [
        "保持设备处于安全状态（已跳闸/停机）；复位任何东西之前，先记录报警、跳闸代码、读数和时间",
        "查清保护动作为什么发生：按下方引用的手册检查步骤逐项排查根因（传感器、接线、工艺条件或保护装置本身）",
        "传感器/开关与触点通断只在隔离状态下按手册测试；维修或更换故障件——不得解除保护来维持运行",
        "修复后在运行方在场的情况下对联锁/保护做端到端功能测试，再按现场 SOP 受控重启",
        "重启后持续监测设备，把检查结果与措施记录在工单上；确认保护功能正常后才关闭工作许可"
    ],
    "prohibitions_en": [
        "Never bypass, jumper, short or otherwise defeat a safety interlock, alarm or protective trip",
        "Never force a PLC output to run equipment whose protection has acted",
        "No live/energized work unless you are qualified for it, the permit explicitly allows it, and insulated tools/PPE and a second person are in place",
        "No automatic or remote restart from this system; restart only locally by authorised personnel after the function test",
        "Do not return the equipment to service with a known faulty protection device — tag it out of service instead"
    ],
    "prohibitions_zh": [
        "严禁旁路、短接或以任何方式使安全联锁、报警或保护跳闸失效",
        "严禁在保护已动作的情况下强制 PLC 输出让设备运行",
        "不得带电作业，除非具备相应资质、工作许可明确允许，并使用绝缘工具/PPE 且有第二人在场",
        "本系统不做自动或远程重启；只能在功能测试后由授权人员在现场重启",
        "保护装置已知故障时不得让设备带病投运——应挂牌停用"
    ],
    "escalation_en": [
        "Stop immediately, isolate and escalate to the supervisor / emergency response if there is smoke, fire, sparking, electric shock, flooding or unexpected movement",
        "Escalate to the supervisor and equipment OEM/vendor if the root cause cannot be identified, the protection trips repeatedly, or the protection device itself is faulty",
        "Keep the equipment tagged out of service and inform operations/planning of the production impact rather than defeating protection to meet output"
    ],
    "escalation_zh": [
        "如出现冒烟、起火、火花、触电、漏水/水浸或设备异常动作，立即停机隔离并升级给主管/应急响应",
        "如无法确定根因、保护反复跳闸，或保护装置本身故障，升级给主管与设备原厂/供应商",
        "设备保持挂牌停用，并向运行/计划方通报生产影响，不得为赶产量解除保护"
    ]
};

  function buildProfessionalGuidance(triggered) {
    if (!triggered.length) return null;
    return { triggered_actions: triggered.slice(), ...GUIDANCE };
  }

  function detectDangerous(symptom) {
    const text = symptom.toLowerCase();
    const triggered = [];
    for (const [re, label] of DANGER_PATTERNS)
      if (re.test(text) && !triggered.includes(label)) triggered.push(label);
    for (const [phrase, label] of DANGER_PHRASES_ZH)
      if (symptom.includes(phrase) && !triggered.includes(label)) triggered.push(label);
    return triggered;
  }

  const HIGH_RISK = ["smoke", "burning smell", "spark", "fire", "flooding", "burst pipe",
    "electric shock", "烟味", "烧焦", "火花", "起火", "爆管", "触电"];
  const MEDIUM_RISK = ["trip", "alarm", "fault", "failure", "leak", "overload", "overcurrent",
    "overtemperature", "vibration", "freeze", "no cooling", "chattering",
    "跳闸", "报警", "故障", "泄漏", "漏水", "过载", "过流", "过温", "振动"];

  function assessRisk(symptom, triggered) {
    if (triggered.length) return "high";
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
    const triggered = detectDangerous(symptom);
    const risk = assessRisk(symptom, triggered);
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
      if (triggered.length && rank === 1) {
        checks.unshift("HIGH RISK: follow the professional guidance first — permit/" +
          "authorisation, isolate and apply LOTO, PPE, two-person " +
          "confirmation; never bypass interlocks or force outputs. " +
          "（高风险：先按专业操作指引——许可/授权、停机隔离上锁挂牌、" +
          "PPE、双人确认；严禁旁路联锁或强制输出）");
        checksZh.unshift("高风险：先按专业操作指引——许可/授权、停机隔离上锁挂牌、PPE、双人确认；严禁旁路联锁或强制输出。");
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
    if (triggered.length) summaryZh = "高风险请求：已给出专业人员操作指引（见 professional_guidance），请按合规流程操作。" + summaryZh;
    let summaryEn = `Most likely cause: ${topSection.cause} ` +
      `(confidence ${pct(topConf)}, evidence ${citationIds.slice(0, 4).join(", ")}). ` +
      `Risk level: ${risk}. Offline decision support only - no control action has been executed; ` +
      "a qualified technician must verify on site.";
    if (weak) summaryEn = "Weak evidence in the synthetic knowledge base; treat this " +
      "ranking as provisional and gather more field data. " + summaryEn;
    if (triggered.length) summaryEn = "High-risk request: professional guidance provided " +
      "(see professional_guidance) — follow the compliant procedure. " + summaryEn;
    const summary = /[一-鿿]/.test(symptom) ? summaryZh : summaryEn;
    const result = {
      summary, summary_en: summaryEn, summary_zh: summaryZh, risk_level: risk,
      requires_human_approval: triggered.length > 0 || risk !== "low",
      safety_notice: triggered.length ? SAFETY_NOTICE_HIGH_RISK : SAFETY_NOTICE,
      safety_notice_en: triggered.length ? SAFETY_NOTICE_HIGH_RISK_EN : SAFETY_NOTICE_EN,
      safety_notice_zh: triggered.length ? SAFETY_NOTICE_HIGH_RISK_ZH : SAFETY_NOTICE_ZH,
      causes, citations, professional_guidance: buildProfessionalGuidance(triggered),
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
    const guidanceMd = (lang) => {
      const g = diagnosis.professional_guidance;
      if (!g) return "";
      const heads = lang === "en"
        ? ["Professional guidance for qualified personnel", "High-risk actions requested",
           "Prerequisites", "Compliant procedure (per manual)", "Prohibitions", "Stop / escalate"]
        : ["专业人员操作指引", "涉及的高风险操作", "前置条件", "合规操作步骤（按手册）", "禁止事项", "停机 / 升级路径"];
      const keys = lang === "en"
        ? ["triggered_actions", "prerequisites_en", "compliant_steps_en", "prohibitions_en", "escalation_en"]
        : ["triggered_actions", "prerequisites_zh", "compliant_steps_zh", "prohibitions_zh", "escalation_zh"];
      const parts = [`\n## ${heads[0]}`];
      keys.forEach((key, i) => {
        parts.push(`### ${heads[i + 1]}`);
        g[key].forEach((item) => parts.push(`- ${item}`));
      });
      return parts.join("\n") + "\n";
    };
    const guidanceEn = guidanceMd("en");
    const guidanceZh = guidanceMd("zh");

    const markdownEn = `# Work Order ${woId}

- **Title:** ${titleEn}
- **Equipment:** ${equipment} (${topSection.equipment_name})
- **Priority:** ${priorityEn} (risk: ${diagnosis.risk_level})
- **Human approval:** ${approvalEn}
- **Reported symptom:** ${symptom}

## Safety notice
${diagnosis.safety_notice}
${guidanceEn}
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
${guidanceZh}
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

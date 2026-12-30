"""Build the static public demo under docs/ (GitHub Pages / Cloudflare Pages).

The demo is a faithful in-browser port of the backend's deterministic
local mode: docs/engine.js mirrors app/retrieval.py, app/diagnosis.py,
app/work_order.py and app/evaluation.py, and docs/data.js is generated
here from the synthetic corpus in data/. No server or API key needed.

Run from the project root:  python3 scripts/build_static_demo.py
Then publish docs/ as-is (GitHub Pages: Settings -> Pages -> main /docs).
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.data_loader import load_corpus  # noqa: E402

DOCS = ROOT / "docs"


def build_data_js() -> None:
    corpus = load_corpus(ROOT / "data")
    data = {
        "counts": corpus.counts,
        "documents": [
            {
                "id": d.id,
                "source_type": d.source_type,
                "title": d.title,
                "section": d.section,
                "text": d.text,
                "excerpt": d.excerpt,
            }
            for d in corpus.documents
        ],
        "sections": [
            {
                "doc_id": s.doc.id,
                "equipment": s.equipment,
                "equipment_name": s.equipment_name,
                "cause": s.cause,
                "cause_zh": s.cause_zh,
                "keywords": s.keywords,
                "checks": s.checks,
                "checks_zh": s.checks_zh,
                "tools": s.tools,
                "related_io": s.related_io,
                "related_alarms": s.related_alarms,
                "safety": s.safety,
            }
            for s in corpus.sections
        ],
        "eval_cases": corpus.eval_cases,
    }
    (DOCS / "data.js").write_text(
        "window.FIELDOPS_DATA = " + json.dumps(data, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    print("data.js", corpus.counts)


def build_index_html() -> None:
    html = (ROOT / "static" / "index.html").read_text(encoding="utf-8")
    html = html.replace('href="/static/favicon.svg"', 'href="favicon.svg"')
    html = html.replace('href="/static/styles.css"', 'href="styles.css"')
    html = html.replace(
        "<strong>Synthetic data · Offline decision support.</strong>\n      Demo only",
        "<strong>Synthetic data demo · Offline decision support.</strong>\n"
        "      Public demo running entirely in your browser (no server, no API key) "
        "on fabricated data. Demo only",
    )
    html = html.replace(
        "Measured on held-out synthetic fault cases with known root causes. "
        "Numbers come live from <code>/api/eval/summary</code>.",
        "Measured on held-out synthetic fault cases with known root causes. "
        "Computed live in your browser over the 50 synthetic cases — "
        "not real-plant accuracy.",
    )
    html = html.replace(
        '<script src="/static/app.js" defer></script>',
        '<script src="data.js" defer></script>\n'
        '  <script src="engine.js" defer></script>\n'
        '  <script src="app.js" defer></script>',
    )
    html = html.replace(
        '<p class="footer-credit">Built by Zhenhong Sun · FieldOps Copilot MVP</p>',
        '<p class="footer-credit">Built by Zhenhong Sun · FieldOps Copilot MVP · '
        '<a href="https://github.com/zhenhong-sun/fieldops-Muse">Source on GitHub</a> '
        "(FastAPI backend + this static in-browser port of the same engine)</p>",
    )
    assert "/static/" not in html and "Synthetic data demo" in html
    (DOCS / "index.html").write_text(html, encoding="utf-8")


def build_app_js() -> None:
    js = (ROOT / "static" / "app.js").read_text(encoding="utf-8")
    start = js.index("async function fetchJson(path, options = {}) {")
    end = js.index("\nfunction currentInput()")
    local_engine = '''/* Static public demo: the same engine runs in-browser (engine.js is a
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
'''
    js = js[:start] + local_engine + js[end + 1 :]
    js = js.replace("Start the FastAPI service, then reload.", "Reload the page to retry.")
    js = js.replace(
        '"No numbers are shown until the backend returns real results."',
        '"No numbers are shown until the in-browser evaluation returns real results."',
    )
    js = js.replace("run the eval suite on the backend first", "reload the page")
    js = js.replace(
        "Talks to same-origin FastAPI endpoints only.",
        "Static demo build: calls the in-browser engine (engine.js).",
    )
    assert "await fetch(path" not in js
    (DOCS / "app.js").write_text(js, encoding="utf-8")


def main() -> None:
    DOCS.mkdir(exist_ok=True)
    shutil.copy(ROOT / "static" / "styles.css", DOCS / "styles.css")
    shutil.copy(ROOT / "static" / "favicon.svg", DOCS / "favicon.svg")
    build_data_js()
    build_index_html()
    build_app_js()
    print("Static demo built in docs/ (engine.js is maintained alongside).")


if __name__ == "__main__":
    main()

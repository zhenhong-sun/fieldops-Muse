"""Load the synthetic corpus: IO list, maintenance manual, alarms, eval cases.

All data under data/ is invented for this demo. Nothing here comes from a
real plant, customer, or PLC program.
"""

from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from .retrieval import BM25Index, Document

_EXCERPT_LEN = 280


def _truncate(text: str, limit: int = _EXCERPT_LEN) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


@dataclass
class ManualSection:
    """One fault chapter of the manual; the unit diagnosis ranks as a cause."""

    doc: Document
    equipment: str
    equipment_name: str
    cause: str
    cause_zh: str
    keywords: list[str]
    checks: list[str]
    checks_zh: list[str]
    tools: list[str]
    related_io: list[str]
    related_alarms: list[str]
    safety: str


@dataclass
class Corpus:
    documents: list[Document]
    sections: list[ManualSection]
    eval_cases: list[dict]
    index: BM25Index = field(init=False)
    by_id: dict[str, Document] = field(init=False)

    def __post_init__(self) -> None:
        self.index = BM25Index(self.documents)
        self.by_id = {doc.id: doc for doc in self.documents}

    @property
    def counts(self) -> dict[str, int]:
        return {
            "io_points": sum(1 for d in self.documents if d.source_type == "io"),
            "manual_sections": len(self.sections),
            "alarms": sum(1 for d in self.documents if d.source_type == "alarm"),
            "eval_cases": len(self.eval_cases),
        }


def _load_io(data_dir: Path) -> list[Document]:
    docs: list[Document] = []
    with open(data_dir / "io_list.csv", newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            text = (
                f"{row['tag']} {row['equipment']} {row['description']} "
                f"type {row['type']} normal {row['normal_state']} "
                f"alarm limit {row['alarm_limit']} unit {row['unit']}"
            )
            docs.append(
                Document(
                    id=row["tag"],
                    source_type="io",
                    title=f"{row['tag']} - {row['description']}",
                    section=row["equipment"],
                    text=text,
                    excerpt=_truncate(
                        f"{row['description']} ({row['type']}, {row['signal_range']}). "
                        f"Normal: {row['normal_state']}. Alarm: {row['alarm_limit']}."
                    ),
                    metadata=dict(row),
                )
            )
    return docs


def _load_alarms(data_dir: Path) -> list[Document]:
    docs: list[Document] = []
    with open(data_dir / "alarms.csv", newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            text = (
                f"{row['alarm_id']} {row['equipment']} {row['tag']} "
                f"{row['alarm_text']} severity {row['severity']}"
            )
            docs.append(
                Document(
                    id=row["alarm_id"],
                    source_type="alarm",
                    title=row["alarm_text"],
                    section=row["equipment"],
                    text=text,
                    excerpt=_truncate(
                        f"{row['alarm_text']} [{row['severity']}, {row['state']}, "
                        f"{row['timestamp']}, tag {row['tag']}]"
                    ),
                    metadata=dict(row),
                )
            )
    return docs


_SECTION_RE = re.compile(r"^## \[(MAN-[\d.]+)\] (.+)$")
_CHAPTER_RE = re.compile(r"^# (Chapter .+)$")
_EQUIPMENT_RE = re.compile(r"^([\w\-]+) \((.+)\)$")


def _split_list(value: str, sep: str = ";") -> list[str]:
    return [item.strip() for item in value.split(sep) if item.strip()]


def _load_manual(data_dir: Path) -> list[ManualSection]:
    raw = (data_dir / "manual.md").read_text(encoding="utf-8")
    sections: list[ManualSection] = []
    chapter = ""
    current: dict | None = None

    def flush() -> None:
        if current is None:
            return
        fields: dict[str, str] = current["fields"]
        detail = " ".join(current["detail"]).strip()
        equipment_match = _EQUIPMENT_RE.match(fields.get("Equipment", ""))
        equipment = equipment_match.group(1) if equipment_match else ""
        equipment_name = equipment_match.group(2) if equipment_match else ""
        keywords = _split_list(fields.get("Symptoms / keywords", ""), sep=",")
        body_text = " ".join(
            [current["title"], equipment, equipment_name, ", ".join(keywords),
             fields.get("Likely cause", ""), fields.get("可能原因", ""), detail]
        )
        doc = Document(
            id=current["id"],
            source_type="manual",
            title=current["title"],
            section=current["chapter"],
            text=body_text,
            excerpt=_truncate(detail or fields.get("Likely cause", "")),
            metadata={"equipment": equipment},
        )
        sections.append(
            ManualSection(
                doc=doc,
                equipment=equipment,
                equipment_name=equipment_name,
                cause=fields.get("Likely cause", current["title"]),
                cause_zh=fields.get("可能原因", ""),
                keywords=keywords,
                checks=_split_list(fields.get("Checks", "")),
                checks_zh=_split_list(fields.get("检查步骤", "")),
                tools=_split_list(fields.get("Tools", "")),
                related_io=_split_list(fields.get("Related IO", ""), sep=","),
                related_alarms=_split_list(fields.get("Related alarms", ""), sep=","),
                safety=fields.get("Safety", ""),
            )
        )

    for line in raw.splitlines():
        chapter_match = _CHAPTER_RE.match(line)
        section_match = _SECTION_RE.match(line)
        if chapter_match:
            chapter = chapter_match.group(1)
        elif section_match:
            flush()
            current = {
                "id": section_match.group(1),
                "title": section_match.group(2).strip(),
                "chapter": chapter,
                "fields": {},
                "detail": [],
            }
        elif current is not None:
            bullet = re.match(r"^- ([^:：]+)[:：] (.+)$", line)
            if bullet:
                current["fields"][bullet.group(1).strip()] = bullet.group(2).strip()
            elif line.strip() and not line.startswith("#"):
                current["detail"].append(line.strip())
    flush()
    return sections


def load_corpus(data_dir: Path) -> Corpus:
    sections = _load_manual(data_dir)
    documents = _load_io(data_dir) + [s.doc for s in sections] + _load_alarms(data_dir)
    eval_cases = json.loads((data_dir / "eval_cases.json").read_text(encoding="utf-8"))
    return Corpus(documents=documents, sections=sections, eval_cases=eval_cases)

"""Optional OpenAI-compatible LLM provider.

The system runs fully offline with deterministic local reasoning when no key
is configured, and reports mode="local" honestly in /api/health. When
OPENAI_COMPATIBLE_BASE_URL / OPENAI_COMPATIBLE_API_KEY /
OPENAI_COMPATIBLE_MODEL are all set, the LLM may only rephrase the diagnosis
summary (causes, citations and safety logic always come from local rules).
Any LLM failure falls back to the local summary and is labelled as such.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class LLMConfig:
    base_url: str = ""
    api_key: str = ""
    model: str = ""

    @classmethod
    def from_env(cls) -> "LLMConfig":
        return cls(
            base_url=os.environ.get("OPENAI_COMPATIBLE_BASE_URL", "").rstrip("/"),
            api_key=os.environ.get("OPENAI_COMPATIBLE_API_KEY", ""),
            model=os.environ.get("OPENAI_COMPATIBLE_MODEL", ""),
        )

    @property
    def configured(self) -> bool:
        return bool(self.base_url and self.api_key and self.model)

    @property
    def mode(self) -> str:
        return "llm" if self.configured else "local"


def enhance_summary(
    config: LLMConfig, symptom: str, local_summary: str, citation_ids: list[str]
) -> Optional[str]:
    """Ask the LLM to rephrase the summary. Return None on any failure.

    The prompt forbids inventing causes or actions: ranking, evidence and
    guardrails stay deterministic and auditable.
    """
    if not config.configured:
        return None
    try:
        import httpx

        response = httpx.post(
            f"{config.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {config.api_key}"},
            json={
                "model": config.model,
                "temperature": 0.2,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You rephrase maintenance diagnosis summaries. "
                            "Do not add new causes, actions, or facts. Keep all "
                            "citation ids exactly as given. Never suggest bypassing "
                            "safety interlocks, jumpering protection, or executing control "
                            "actions; high-risk requests get compliant professional "
                            "guidance (permit, LOTO, PPE, two-person confirmation) only."
                        ),
                    },
                    {
                        "role": "user",
                        "content": (
                            f"Symptom: {symptom}\n"
                            f"Citation ids: {', '.join(citation_ids)}\n"
                            f"Summary to rephrase:\n{local_summary}"
                        ),
                    },
                ],
            },
            timeout=15.0,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"].strip()
        return content[:1500] if content else None
    except Exception:
        # Deliberately broad: any provider/network/parse failure must fall
        # back to local reasoning instead of breaking diagnosis.
        return None

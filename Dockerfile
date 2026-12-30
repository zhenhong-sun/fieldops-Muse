# FieldOps Copilot — single-container image.
# Runs fully offline in local mode; an LLM provider is optional and is
# configured purely through environment variables (see .env.example).
FROM python:3.12-slim

# Keep Python output unbuffered and avoid writing .pyc files into the image.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install dependencies first so this layer is cached across code changes.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Application code, synthetic corpus, static frontend, eval harness and its
# latest results. eval/ is kept in the repo (results.json / REPORT.md are
# not gitignored) so this COPY always has a source; run
# `python scripts/run_eval.py` before building if you want fresh numbers
# baked into the image.
COPY app ./app
COPY data ./data
COPY static ./static
COPY scripts ./scripts
COPY eval ./eval

# Run as a non-root user. The app only reads its corpus at runtime; eval
# results are written by scripts/run_eval.py outside the serving path.
RUN useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Liveness probe against the API's own health endpoint (no extra tooling
# needed in the slim image).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

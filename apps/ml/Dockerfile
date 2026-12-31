FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1
WORKDIR /app

RUN useradd --create-home --uid 10001 service

COPY apps/ml/pyproject.toml ./
COPY apps/ml/src ./src
COPY apps/ml/data ./data
RUN pip install --no-cache-dir .

# The ontology is generated from packages/core and shared across languages.
COPY schema /schema
ENV IFTOMORROW_SCHEMA=/schema/ontology.json

USER service
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status==200 else 1)"

CMD ["uvicorn", "iftomorrow_ml.api:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]

# Developer build image for the gateway service. Build context is the repository root (see docker-compose.yml).
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY gateway/requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt
RUN pip install "psycopg[binary]>=3.2,<4"
COPY shared /app/shared
COPY harness /app/harness
COPY gateway /app/gateway
RUN useradd --create-home --uid 10001 arcade && mkdir -p /data && chown arcade /data
USER arcade
# Inside the private compose network the service listens on all container interfaces; no port is published.
ENV BIND_HOST=0.0.0.0 ARCADE_DATA_DIR=/data
EXPOSE 8300
HEALTHCHECK --interval=10s --timeout=4s --start-period=60s --retries=6   CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8300/api/health', timeout=3)"
CMD ["python", "-X", "utf8", "gateway/main.py"]

# CI image for athena-ui: Node 24 with Chromium (the full Debian image already has git).
# Built on the Docker runner as local/ci-node24-chromium:1. Rebuild with a new tag about monthly for Chromium security updates.
FROM node:24.11.1-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium \
 && rm -rf /var/lib/apt/lists/*

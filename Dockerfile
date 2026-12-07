# CVForge production image. Includes Chromium so Puppeteer can print PDFs.
FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ca-certificates \
    fonts-liberation \
    fonts-dejavu-core \
    fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    NODE_ENV=production

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev && npm cache clean --force

COPY . .

RUN mkdir -p logs server/uploads/photos \
    && useradd --create-home --uid 1001 appuser \
    && chown -R appuser:appuser /app

USER appuser

# Do not EXPOSE a fixed port. Railway injects PORT and routes the public
# domain to that value. An EXPOSE 3000 pins the domain to 3000 and the
# proxy then reports "Application failed to respond".

CMD ["node", "server/src/server.js"]

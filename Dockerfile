# Image ghim cả tag lẫn digest (đổi phiên bản: cập nhật cả hai)
ARG NODE_IMAGE=node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f

# ---------- 1. Cài toàn bộ dependency để build (không chạy install script) ----------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund

# ---------- 2. Build frontend ----------
FROM deps AS build
COPY tsconfig.json vite.config.ts index.html ./
COPY scripts ./scripts
COPY src ./src
COPY public ./public
RUN npm run build

# ---------- 3. Chỉ dependency chạy thật (express, multer, sharp, heic-decode) ----------
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force

# ---------- 4. Runtime tối giản ----------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    DIST_DIR=/app/dist \
    NODE_OPTIONS="--max-old-space-size=384 --disable-proto=delete"
WORKDIR /app

# Gỡ npm/corepack/yarn khỏi image chạy: không cần, bớt bề mặt tấn công
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && mkdir -p /data && chown node:node /data && chmod 750 /data

COPY --from=prod-deps --chown=root:root /app/node_modules ./node_modules
COPY --chown=root:root package.json ./
COPY --chown=root:root server/config.mjs server/auth.mjs server/images.mjs server/store.mjs server/index.mjs ./server/
COPY --from=build --chown=root:root /app/dist ./dist

USER node
EXPOSE 3000
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server/index.mjs"]

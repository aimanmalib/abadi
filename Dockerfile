# One container: the Node server (PWA static files + no-wallet demo), bundled into one file. deploy/deploy.sh builds
# it from a clean `git archive` of HEAD. Pattern from Tirai's Dockerfile (Apache-2.0, same author).
FROM node:22-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci --no-audit --no-fund
COPY . .
RUN cd web && npx vite build && cd .. && node scripts/build-server.mjs

FROM node:22-alpine
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 ABADI_ROOT=/app ABADI_STATIC=web/dist
WORKDIR /app
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/web/dist ./web/dist
COPY config ./config
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "dist-server/main.js"]

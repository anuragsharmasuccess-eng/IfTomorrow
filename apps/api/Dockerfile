# Build stage: compile @iftomorrow/core and the service together, because the
# service depends on core through a file: link.
FROM node:24-alpine AS build
WORKDIR /repo

COPY packages/core/package.json packages/core/package-lock.json ./packages/core/
RUN cd packages/core && npm ci --ignore-scripts

COPY packages/core ./packages/core
RUN cd packages/core && npm run build

COPY apps/api/package.json apps/api/package-lock.json ./apps/api/
RUN cd apps/api && npm ci --ignore-scripts

COPY apps/api ./apps/api
RUN cd apps/api && npm run build && npm prune --omit=dev

# Runtime stage: no compiler, no test fixtures, no source maps of the toolchain.
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Run unprivileged. The node image ships a `node` user for exactly this.
COPY --from=build --chown=node:node /repo/packages/core/build ./packages/core/build
COPY --from=build --chown=node:node /repo/packages/core/package.json ./packages/core/
COPY --from=build --chown=node:node /repo/apps/api/build ./apps/api/build
COPY --from=build --chown=node:node /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=node:node /repo/apps/api/package.json ./apps/api/

USER node
WORKDIR /app/apps/api
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "build/src/index.js"]

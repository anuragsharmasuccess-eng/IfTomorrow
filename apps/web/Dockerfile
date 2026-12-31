FROM node:24-alpine AS build
WORKDIR /repo

COPY packages/core/package.json packages/core/package-lock.json ./packages/core/
RUN cd packages/core && npm ci --ignore-scripts
COPY packages/core ./packages/core
RUN cd packages/core && npm run build

COPY apps/web/package.json apps/web/package-lock.json ./apps/web/
RUN cd apps/web && npm ci --ignore-scripts
COPY apps/web ./apps/web

# Baked in at build time, because a static bundle has no runtime environment.
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN cd apps/web && npm run build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

# The model and the WASM runtime, served from the app's own origin so that no
# third-party host is contacted by users and the content policy stays
# same-origin. Shared with the 0.8.0 app rather than duplicated: 33 MB of
# identical bytes in the repository twice would help nobody.
COPY dist/ai /usr/share/nginx/html/ai

COPY infra/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080

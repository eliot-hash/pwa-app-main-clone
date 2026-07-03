FROM node:22-alpine AS base
WORKDIR /workspace
# Resilient registry retries (fetch-retries/timeouts) — avoids ECONNRESET flakes.
COPY .npmrc /root/.npmrc
RUN apk add --no-cache python3 make g++ libc6-compat

# deps: single workspace install — layer is identical across all services → cached
FROM base AS deps
WORKDIR /workspace

COPY package*.json ./
COPY pwa-shared/package*.json            ./pwa-shared/
COPY pwa-prisma/package*.json            ./pwa-prisma/
COPY pwa-protos/package*.json            ./pwa-protos/
COPY pwa-auth-service/package*.json      ./pwa-auth-service/
COPY pwa-api-gateway/package*.json       ./pwa-api-gateway/
COPY pwa-manager/package*.json           ./pwa-manager/
COPY pwa-push-service/package*.json      ./pwa-push-service/
COPY pwa-domain-manager/package*.json    ./pwa-domain-manager/
COPY pwa-org-service/package*.json       ./pwa-org-service/
COPY pwa-analytics-service/package*.json ./pwa-analytics-service/
COPY pwa-event-handler/package*.json     ./pwa-event-handler/
COPY pwa-telegram-service/package*.json  ./pwa-telegram-service/
COPY pwa-logger/package*.json            ./pwa-logger/
COPY pwa-cloak-service/package*.json     ./pwa-cloak-service/
COPY pwa-billing-service/package*.json   ./pwa-billing-service/
COPY pwa-assets/package*.json            ./pwa-assets/

RUN npm ci --legacy-peer-deps

FROM deps AS build
WORKDIR /workspace

COPY ./pwa-assets   ./pwa-assets
COPY ./pwa-protos   ./pwa-protos
COPY ./tsconfig.json ./tsconfig.json

WORKDIR /workspace/pwa-assets
RUN mkdir -p ./protos && cp -r ../pwa-protos/protos/* ./protos/
RUN npx nest build -p tsconfig.json

FROM node:22-alpine AS runner
WORKDIR /workspace/pwa-assets
ENV NODE_ENV=production

COPY .npmrc /root/.npmrc
COPY ./pwa-assets/package*.json ./
RUN npm ci --omit=dev --legacy-peer-deps

COPY --from=build /workspace/pwa-assets/dist   ./dist
COPY --from=build /workspace/pwa-assets/protos ./protos

# main.js nesting under dist/ depends on the build's rootDir inference — resolve
# it at runtime so the entrypoint is correct regardless.
CMD ["sh", "-c", "node \"$(find dist -name main.js | head -1)\""]

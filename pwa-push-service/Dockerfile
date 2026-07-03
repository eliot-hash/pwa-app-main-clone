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

RUN npm ci --legacy-peer-deps

FROM deps AS build
WORKDIR /workspace


COPY ./pwa-push-service        ./pwa-push-service
COPY ./pwa-prisma   ./pwa-prisma
COPY ./pwa-shared   ./pwa-shared
COPY ./pwa-protos   ./pwa-protos
COPY ./tsconfig.json ./tsconfig.json

WORKDIR /workspace/pwa-push-service
RUN mkdir -p ./prisma && cp ../pwa-prisma/prisma/schema.prisma ./prisma/schema.prisma
RUN npx prisma generate --schema=./prisma/schema.prisma
RUN mkdir -p ./protos && cp -r ../pwa-protos/protos/* ./protos/
RUN npx nest build -p tsconfig.json

FROM node:22-alpine AS runner
WORKDIR /workspace/pwa-push-service
ENV NODE_ENV=production


COPY .npmrc /root/.npmrc
COPY ./pwa-push-service/package*.json ./
RUN npm install --omit=dev --legacy-peer-deps

COPY --from=build /workspace/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /workspace/pwa-push-service/dist           ./dist
COPY --from=build /workspace/pwa-push-service/protos ./protos

CMD ["node", "dist/pwa-push-service/src/main.js"]

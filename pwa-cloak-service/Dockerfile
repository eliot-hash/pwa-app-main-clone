FROM node:22-alpine AS base
WORKDIR /workspace
RUN apk add --no-cache python3 make g++ libc6-compat

FROM base AS deps
WORKDIR /workspace

COPY ./pwa-cloak-service/package*.json ./pwa-cloak-service/
COPY ./pwa-shared/package*.json      ./pwa-shared/
COPY ./pwa-protos/package*.json      ./pwa-protos/
COPY ./pwa-prisma/package*.json      ./pwa-prisma/
COPY ./pwa-logger/package*.json      ./pwa-logger/

WORKDIR /workspace/pwa-cloak-service
RUN npm ci --legacy-peer-deps && npm install -g @nestjs/cli

WORKDIR /workspace/pwa-shared
RUN npm ci --legacy-peer-deps

WORKDIR /workspace/pwa-prisma
RUN npm ci --legacy-peer-deps

WORKDIR /workspace/pwa-logger
RUN npm ci --legacy-peer-deps

FROM deps AS build
WORKDIR /workspace

COPY ./pwa-cloak-service ./pwa-cloak-service
COPY ./pwa-shared      ./pwa-shared/
COPY ./pwa-protos      ./pwa-protos/
COPY ./pwa-prisma      ./pwa-prisma/
COPY ./pwa-logger      ./pwa-logger/
COPY ./tsconfig.json ./tsconfig.json

WORKDIR /workspace/pwa-cloak-service
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /workspace/pwa-cloak-service/dist ./dist
COPY --from=build /workspace/pwa-cloak-service/package*.json ./
RUN npm ci --omit=dev --legacy-peer-deps
COPY --from=build /workspace/pwa-protos/protos ./protos

CMD ["node", "dist/pwa-cloak-service/src/main.js"]

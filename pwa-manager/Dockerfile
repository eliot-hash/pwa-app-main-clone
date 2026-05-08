FROM node:22-alpine AS base
WORKDIR /workspace
RUN apk add --no-cache python3 make g++ libc6-compat

FROM base AS deps
WORKDIR /workspace

COPY ./pwa-manager/package*.json     ./pwa-manager/
COPY ./pwa-prisma/package*.json      ./pwa-prisma/
COPY ./pwa-shared/package*.json      ./pwa-shared/
COPY ./pwa-protos/package*.json      ./pwa-protos/

WORKDIR /workspace/pwa-manager
RUN npm ci --legacy-peer-deps

WORKDIR /workspace/pwa-prisma
RUN npm ci --legacy-peer-deps

WORKDIR /workspace/pwa-shared
RUN npm ci --legacy-peer-deps

FROM deps AS build
WORKDIR /workspace

COPY ./pwa-manager      ./pwa-manager
COPY ./pwa-prisma       ./pwa-prisma
COPY ./pwa-shared       ./pwa-shared
COPY ./pwa-protos       ./pwa-protos
COPY ./tsconfig.json ./tsconfig.json

WORKDIR /workspace/pwa-prisma
RUN npx prisma generate --schema=./prisma/schema.prisma

WORKDIR /workspace/pwa-manager
RUN mkdir -p ./prisma \
    && cp ../pwa-prisma/prisma/schema.prisma ./prisma/schema.prisma
RUN npx prisma generate --schema=./prisma/schema.prisma

RUN mkdir -p ./protos \
    && cp -r ../pwa-protos/protos/* ./protos/
RUN npx nest build -p tsconfig.json

FROM node:22-alpine AS runner
WORKDIR /workspace/pwa-manager

COPY --from=build /workspace/pwa-manager/dist         ./dist
COPY --from=build /workspace/pwa-manager/node_modules ./node_modules
RUN npm prune --production
COPY ./pwa-manager/package*.json ./
COPY --from=build /workspace/pwa-manager/protos ./protos

CMD ["node", "dist/pwa-manager/src/main.js"]
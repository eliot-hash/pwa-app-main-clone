FROM golang:1.26-alpine AS builder
WORKDIR /app
RUN apk add --no-cache git ca-certificates

COPY pwa-router/go.mod pwa-router/go.sum ./
RUN go mod download

COPY pwa-router/src/ ./src/
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -trimpath -o /app/pwa-router ./src/

# Minimal runtime: the router is a single static Go binary (config-cache only —
# no build/SFTP/node). PWA pages are built and hosted separately.
FROM alpine:3.20
WORKDIR /app
RUN apk add --no-cache ca-certificates
COPY --from=builder /app/pwa-router .

EXPOSE 8089
CMD ["./pwa-router"]

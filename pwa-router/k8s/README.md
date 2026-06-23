# pwa-router on Kubernetes (shared, multi-replica)

`pwa-router.yaml` runs the router as a shared, stateless service with N
interchangeable replicas. Kubernetes balances HTTP traffic across them via the
`ClusterIP` **Service** (kube-proxy, L4).

## Deploy

```bash
# Secret with the shared DB + Redis credentials the router needs:
kubectl -n pwa create secret generic pwa-router-secrets \
  --from-literal=database-url='postgresql://USER:PASS@HOST:5432/DB?schema=public' \
  --from-literal=redis-password=''   # omit if Redis has no auth

kubectl apply -f pwa-router/k8s/pwa-router.yaml
kubectl -n pwa rollout status deploy/pwa-router
```

Other in-cluster services reach it at `http://pwa-router.pwa.svc.cluster.local:8089/config?host=<domain>`.

## How the load is split

The Service balances **per TCP connection** (iptables = random, IPVS = rr/`lc`),
not per HTTP request. So an even split requires the **caller to open a new
connection per request** — i.e. disable HTTP keep-alive on the `/config` client.
`/config` calls are short and infrequent, so the extra TCP handshake is cheap.

If the caller instead pools connections (keep-alive / HTTP-2 / gRPC), all its
requests stick to one replica. In that case put an L7 proxy (Traefik/Ingress)
in front, or switch kube-proxy to IPVS `lc`.

### Consumer snippet — disable keep-alive

There is currently **no `/config` caller in this repo** (the router is consumed
by an external edge component). Wherever that caller lives, configure its HTTP
client to not reuse connections:

**Go (`net/http`)**

```go
client := &http.Client{
    Timeout: 2 * time.Second,
    Transport: &http.Transport{
        DisableKeepAlives: true, // new TCP conn per request → even Service spread
    },
}
resp, err := client.Get("http://pwa-router.pwa.svc.cluster.local:8089/config?host=" + url.QueryEscape(host))
```

**Node (axios / undici)**

```ts
import axios from "axios";
import http from "http";

const routerClient = axios.create({
  baseURL: "http://pwa-router.pwa.svc.cluster.local:8089",
  // keepAlive:false → a fresh socket per request
  httpAgent: new http.Agent({ keepAlive: false }),
  headers: { Connection: "close" },
});

const { data } = await routerClient.get("/config", { params: { host } });
```

Equivalent for any client: send `Connection: close` and don't reuse sockets.

## Auto-scaling — by server load, not by campaign

Replicas are **identical and interchangeable** (`CAMPAIGN_ID=""`): every replica
caches and serves every route, so they scale purely with traffic/CPU, not per
campaign.

The `HorizontalPodAutoscaler` in `pwa-router.yaml` scales the replica **count**
by CPU utilization (needs `metrics-server`) — that is the load-based signal. It
decides *how many* pods exist; the Service still does the per-request routing
across the ready replicas. Tune `minReplicas`/`maxReplicas`/`averageUtilization`
to your load profile.

Each replica hydrates the full route set on startup and resyncs every
`ROUTER_CACHE_RESYNC_SECONDS` (60s), with instant cross-replica invalidation
over the shared Redis pub/sub bus — so adding replicas spreads request load
without losing cache effectiveness (the per-replica DB resync is one bulk query
per interval, not per request).

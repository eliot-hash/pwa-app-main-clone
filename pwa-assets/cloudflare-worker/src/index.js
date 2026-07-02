// Serves objects from a PRIVATE Backblaze B2 bucket at cdn.<domain>/<key>,
// authenticating to B2 with an application key (Worker secrets B2_KEY_ID /
// B2_APP_KEY) and caching at the Cloudflare edge. The bucket stays private.
const BUCKET = "pwa-bucket";
let authPromise = null; // per-isolate cache of the B2 auth

async function authorize(env) {
  const basic = btoa(`${env.B2_KEY_ID}:${env.B2_APP_KEY}`);
  const r = await fetch(
    "https://api.backblazeb2.com/b2api/v3/b2_authorize_account",
    { headers: { Authorization: `Basic ${basic}` } },
  );
  if (!r.ok) throw new Error(`b2 authorize failed: ${r.status}`);
  const d = await r.json();
  return {
    token: d.authorizationToken,
    downloadUrl: d.apiInfo.storageApi.downloadUrl,
  };
}

async function getAuth(env, force) {
  if (force || !authPromise) authPromise = authorize(env);
  try {
    return await authPromise;
  } catch (e) {
    authPromise = null;
    throw e;
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    const cache = caches.default;
    const hit = await cache.match(request);
    if (hit) return hit;

    const path = url.pathname.replace(/^\/+/, "");
    const download = (auth) =>
      fetch(`${auth.downloadUrl}/file/${BUCKET}/${path}`, {
        headers: { Authorization: auth.token },
      });

    let auth = await getAuth(env, false);
    let res = await download(auth);
    if (res.status === 401) {
      auth = await getAuth(env, true); // token expired → re-auth once
      res = await download(auth);
    }

    res = new Response(res.body, res);
    res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    if (res.ok) ctx.waitUntil(cache.put(request, res.clone()));
    return res;
  },
};

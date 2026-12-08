import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("GET /api/health is answered by the edge", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.com/api/health"),
    {},
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.service, "dhenora-cloudflare-edge");
});

test("missing origin is reported clearly", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.com/api/ready"),
    {},
  );
  assert.equal(response.status, 503);
});

test("forwards API path, query, method, body and webhook signature header unchanged", async (t) => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (request) => {
    captured = request;
    return new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: { "content-type": "application/json" }
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const raw = '{"event":"PAYMENT_SUCCESS","amount":123.45}';
  const request = new Request(
    "https://api.example.com/api/payments/webhook?source=cashfree",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": "signature-sample",
        "x-vercel-forwarded-for": "203.0.113.10"
      },
      body: raw
    }
  );

  const response = await worker.fetch(request, {
    ORIGIN_API_URL: "https://origin.example.com"
  });

  assert.equal(response.status, 201);
  assert.equal(captured.url, "https://origin.example.com/api/payments/webhook?source=cashfree");
  assert.equal(captured.method, "POST");
  assert.equal(captured.headers.get("x-webhook-signature"), "signature-sample");
  assert.equal(captured.headers.get("x-vercel-forwarded-for"), "203.0.113.10");
  assert.equal(await captured.text(), raw);
});

test("client-supplied x-dhenora-* headers are discarded; trusted client IP and edge secret are added", async (t) => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (request) => { captured = request; return new Response("{}", { status: 200 }); };
  t.after(() => { globalThis.fetch = originalFetch; });

  await worker.fetch(new Request("https://api.example.com/api/auth/login", {
    method: "POST",
    headers: {
      "cf-connecting-ip": "198.51.100.7",
      "x-dhenora-client-ip": "1.2.3.4",
      "x-dhenora-edge-secret": "guess",
      "x-dhenora-anything": "spoof"
    },
    body: "{}"
  }), { ORIGIN_API_URL: "https://origin.example.com", EDGE_SHARED_SECRET: "s3cret-value" });

  assert.equal(captured.headers.get("x-dhenora-client-ip"), "198.51.100.7");
  assert.equal(captured.headers.get("x-dhenora-edge-secret"), "s3cret-value");
  assert.equal(captured.headers.get("x-dhenora-anything"), null);
});

test("no edge secret header is sent when EDGE_SHARED_SECRET is not configured", async (t) => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (request) => { captured = request; return new Response("{}", { status: 200 }); };
  t.after(() => { globalThis.fetch = originalFetch; });
  await worker.fetch(new Request("https://api.example.com/api/orders/mine", { headers: { "x-dhenora-edge-secret": "spoof" } }),
    { ORIGIN_API_URL: "https://origin.example.com" });
  assert.equal(captured.headers.get("x-dhenora-edge-secret"), null);
});

function fakeCaches() {
  const store = new Map();
  return {
    store,
    default: {
      async match(req) { const hit = store.get(req.url); return hit ? hit.clone() : undefined; },
      async put(req, res) { store.set(req.url, res.clone()); }
    }
  };
}

test("storefront is cached at the edge: second request is a HIT and never reaches the origin", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  let originCalls = 0;
  globalThis.fetch = async () => { originCalls++; return new Response(JSON.stringify({ products: [] }), { status: 200, headers: { "content-type": "application/json" } }); };
  globalThis.caches = fakeCaches();
  t.after(() => { globalThis.fetch = originalFetch; globalThis.caches = originalCaches; });
  const env = { ORIGIN_API_URL: "https://origin.example.com" };

  const first = await worker.fetch(new Request("https://api.example.com/api/public/storefront"), env);
  assert.equal(first.headers.get("x-dhenora-cache"), "MISS");
  // different query string must map to the same cache entry (no cache-busting against the origin)
  const second = await worker.fetch(new Request("https://api.example.com/api/public/storefront?bust=" + Date.now()), env);
  assert.equal(second.headers.get("x-dhenora-cache"), "HIT");
  assert.deepEqual(await second.json(), { products: [] });
  assert.equal(originCalls, 1);
});

test("errors and non-cacheable routes are never stored at the edge", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  let status = 500;
  globalThis.fetch = async () => new Response("{}", { status });
  const fake = fakeCaches();
  globalThis.caches = fake;
  t.after(() => { globalThis.fetch = originalFetch; globalThis.caches = originalCaches; });
  const env = { ORIGIN_API_URL: "https://origin.example.com" };

  await worker.fetch(new Request("https://api.example.com/api/public/storefront"), env);
  assert.equal(fake.store.size, 0, "a 500 must not be cached");

  status = 200;
  await worker.fetch(new Request("https://api.example.com/api/orders/mine"), env);
  await worker.fetch(new Request("https://api.example.com/api/public/storefront", { method: "POST", body: "{}" }), env);
  assert.equal(fake.store.size, 0, "only GET /api/public/storefront is cacheable");
});

test("an unreachable origin returns a clean 502", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("boom"); };
  t.after(() => { globalThis.fetch = originalFetch; });
  const response = await worker.fetch(new Request("https://api.example.com/api/auth/me"), { ORIGIN_API_URL: "https://origin.example.com" });
  assert.equal(response.status, 502);
});

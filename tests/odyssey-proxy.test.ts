import assert from "node:assert/strict";
import { test } from "node:test";
import { handleOdysseyProxy } from "../server/odyssey-proxy.ts";
import { getPlaceSummary } from "../src/features/discovery/data/place-summary.ts";
import { V2RequestError } from "../src/features/discovery/data/v2-client.ts";

const site = "https://local.hrxlou.com";
const env = {
  ODYSSEY_API_BASE_URL: "https://odyssey.example",
  ODYSSEY_PROXY_SECRET: "test-secret",
};

test("the proxy relays status and Retry-After with headers it builds itself", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { success: false, data: null },
      {
        status: 429,
        headers: { "Retry-After": "9", "Set-Cookie": "upstream=1" },
      },
    ),
  );
  const path = "/api/v2/places/1557/summary?lang=ko";
  const response = await handleOdysseyProxy(
    new Request(site + path, {
      headers: {
        "Sec-Fetch-Site": "same-origin",
        "X-Forwarded-For": "198.51.100.5",
        "X-Odyssey-Proxy": "client-supplied",
        Cookie: "browser=1",
      },
    }),
    env,
    "203.0.113.7",
  );
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(String(url), env.ODYSSEY_API_BASE_URL + path);
  assert.equal(options?.redirect, "manual");
  const outgoing = new Headers(options?.headers);
  assert.equal(outgoing.get("X-Odyssey-Proxy"), "test-secret");
  assert.equal(outgoing.get("X-Forwarded-For"), "203.0.113.7");
  assert.equal(outgoing.get("Cookie"), null);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "9");
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.deepEqual(await response.json(), { success: false, data: null });
});

test("unknown routes, cross-site requests and writes stop before the backend", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  assert.equal(
    (await handleOdysseyProxy(new Request(site + "/api/v2/admin"), env)).status,
    404,
  );
  assert.equal(
    (
      await handleOdysseyProxy(
        new Request(site + "/api/v2/meta", {
          headers: { "Sec-Fetch-Site": "cross-site" },
        }),
        env,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await handleOdysseyProxy(
        new Request(site + "/api/v2/meta", { method: "POST" }),
        env,
      )
    ).status,
    405,
  );
  assert.equal(fetch.mock.callCount(), 0);
});

test("upstream redirects stop at the proxy", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.redirect("https://unrelated.example", 302),
  );
  const response = await handleOdysseyProxy(
    new Request(site + "/api/v2/meta"),
    env,
  );
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Location"), null);
  assert.equal(fetch.mock.callCount(), 1);
});

test("the summary client handles content, no grounded summary, and API errors", async (t) => {
  const data = {
    summary: "지역 음식점입니다.",
    sources: [{ name: "Google Maps", url: "https://maps.google.com/" }],
  };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data }),
  );
  assert.deepEqual(await getPlaceSummary("1557", "ko"), data);
  assert.match(
    String(fetch.mock.calls[0].arguments[0]),
    /\/api\/v2\/places\/1557\/summary\?lang=ko$/,
  );
  fetch.mock.mockImplementation(async () =>
    Response.json({ success: true, data: { summary: null, sources: [] } }),
  );
  assert.equal(await getPlaceSummary("1557", "en"), null);
  for (const status of [429, 502]) {
    fetch.mock.mockImplementation(async () => new Response(null, { status }));
    await assert.rejects(
      getPlaceSummary("1557", "ko"),
      (error) => error instanceof V2RequestError && error.status === status,
    );
  }
});

import test from "node:test";
import assert from "node:assert/strict";

import { apiRequest, updateCsrfToken } from "../../frontend/js/api-client.mjs";

test("sends an empty JSON object for POST requests without a payload", async () => {
  const originalFetch = globalThis.fetch;
  updateCsrfToken("csrf-test-token");
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true, csrf: "csrf-rotated" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    await apiRequest("logout", { method: "POST" });
    assert.equal(request.options.body, "{}");
    assert.equal(request.options.headers["X-CSRF-Token"], "csrf-test-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("surfaces API errors to the caller", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ ok: false, error: "Not authorized" }),
    { status: 403, headers: { "Content-Type": "application/json" } }
  );

  try {
    await assert.rejects(apiRequest("create-user", { method: "POST", body: {} }), /Not authorized/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

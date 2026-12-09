import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyTelegram } from "../server/auth.js";
import handler from "../api/state.js";
import { blank } from "../js/core.js";
const token = "test-only-token",
  now = 1800000000;
function signed(date = now) {
  const p = new URLSearchParams({
    auth_date: String(date),
    user: JSON.stringify({ id: 12345, first_name: "Test" }),
  });
  const text = [...p.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  p.set(
    "hash",
    createHmac(
      "sha256",
      createHmac("sha256", "WebAppData").update(token).digest(),
    )
      .update(text)
      .digest("hex"),
  );
  return p.toString();
}
test("accept valid signature and verified user", () =>
  assert.equal(verifyTelegram(signed(), token, now), "12345"));
test("reject forged Telegram user", () =>
  assert.throws(() =>
    verifyTelegram(signed().replace("12345", "54321"), token, now),
  ));
test("reject expired and future sessions", () => {
  assert.throws(() => verifyTelegram(signed(now - 90000), token, now));
  assert.throws(() => verifyTelegram(signed(now + 120), token, now));
});
test("reject duplicate fields and missing signatures", () => {
  assert.throws(() =>
    verifyTelegram(signed() + "&auth_date=" + now, token, now),
  );
  assert.throws(() => verifyTelegram("user=123", token, now));
});
function res() {
  return {
    code: 200,
    body: null,
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json(x) {
      this.body = x;
      return this;
    },
  };
}
test("unconfigured cloud returns explicit 503", async () => {
  const old = process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_BOT_TOKEN;
  const r = res();
  await handler({ method: "GET", headers: {} }, r);
  assert.equal(r.code, 503);
  if (old) process.env.TELEGRAM_BOT_TOKEN = old;
});
for (const modern of [true, false]) {
  test(`cloud GET supports ${modern ? "modern secret" : "legacy service-role"} key headers`, async (t) => {
    const env = {
      TELEGRAM_BOT_TOKEN: token,
      SUPABASE_URL: "https://test.invalid",
      SUPABASE_SERVICE_ROLE_KEY: "legacy-test-key",
      SUPABASE_SECRET_KEY: modern ? "sb_secret_test-only" : "",
      PRIKORM_LEGACY_IMPORT: "false",
    };
    const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
    t.after(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
    Object.assign(process.env, env);
    const calls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push(url);
      assert.equal(options.headers.apikey, modern ? "sb_secret_test-only" : "legacy-test-key");
      assert.equal(options.headers.Authorization, modern ? undefined : "Bearer legacy-test-key");
      return { ok: true, status: 200, json: async () => [] };
    });
    const r = res();
    await handler({ method: "GET", headers: {
      "x-telegram-init-data": signed(Math.floor(Date.now() / 1000)),
    } }, r);
    assert.equal(r.code, 200);
    assert.equal(r.body.revision, 0);
    assert.equal(r.body.data, null);
    assert.equal(calls.length, 2);
  });
}
test("API detects atomic revision conflicts and does not report saved", async () => {
  const original = globalThis.fetch;
  Object.assign(process.env, {
    TELEGRAM_BOT_TOKEN: token,
    SUPABASE_URL: "https://test.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
  });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    return {
      ok: true,
      status: 200,
      json: async () => (url.includes("members") ? [] : null),
    };
  };
  try {
    const r = res();
    await handler(
      {
        method: "PUT",
        headers: {
          "x-telegram-init-data": signed(Math.floor(Date.now() / 1000)),
        },
        body: { data: blank(), revision: 2 },
      },
      r,
    );
    assert.equal(r.code, 409);
    assert.ok(calls[1].endsWith("rpc/prikorm_save"));
  } finally {
    globalThis.fetch = original;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

for (const concurrentSave of [false, true]) {
  test(`legacy import returns a persisted revision${concurrentSave ? " and preserves a concurrent save" : ""}`, async () => {
    const originalFetch = globalThis.fetch;
    const env = {
      TELEGRAM_BOT_TOKEN: token,
      SUPABASE_URL: "https://test.invalid",
      SUPABASE_SERVICE_ROLE_KEY: "test",
      PRIKORM_LEGACY_IMPORT: "true",
    };
    const originalEnv = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
    Object.assign(process.env, env);
    const legacy = { logs: [{ pid: "p0", date: "2026-12-01", note: "Old cloud entry" }] };
    const newer = blank();
    newer.logs = [{ id: "new", pids: ["p1"], date: "2026-12-02", symptoms: [], note: "Other device" }];
    let stored = null;
    const writes = [];
    globalThis.fetch = async (url, options) => {
      let payload;
      if (url.includes("prikorm_members?")) payload = [];
      else if (url.includes("prikorm_diaries?")) payload = stored ? [stored] : [];
      else if (url.includes("user_data?telegram_id=eq.12345&select=data")) payload = [{ data: legacy }];
      else if (url.endsWith("rpc/prikorm_save")) {
        assert.equal(options.method, "POST");
        const args = JSON.parse(options.body);
        writes.push(args);
        // Simulate another device winning the atomic insert before this request.
        stored = concurrentSave ? { data: newer, revision: 2 } : { data: args.p_data, revision: 1 };
        payload = concurrentSave ? null : 1;
      } else throw Error(`Unexpected request: ${url}`);
      return { ok: true, status: 200, json: async () => payload };
    };
    try {
      const r = res();
      await handler({ method: "GET", headers: {
        "x-telegram-init-data": signed(Math.floor(Date.now() / 1000)),
      } }, r);
      assert.equal(r.code, 200);
      assert.equal(r.body.owner, "12345");
      assert.equal(r.body.revision, concurrentSave ? 2 : 1);
      assert.deepEqual(r.body.data, stored.data);
      assert.equal(writes.length, 1);
      assert.equal(writes[0].p_owner, "12345");
      assert.equal(writes[0].p_revision, 0);
      assert.deepEqual(writes[0].p_data.logs[0].pids, ["p0"]);
      assert.equal(r.body.data.logs[0].note, concurrentSave ? "Other device" : "Old cloud entry");
    } finally {
      globalThis.fetch = originalFetch;
      for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
}

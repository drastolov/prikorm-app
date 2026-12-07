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

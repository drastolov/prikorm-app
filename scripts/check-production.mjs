// Runs only in the trusted Production build. Never prints credentials or diary data.
import { createHmac, randomInt, randomUUID } from "node:crypto";
import state from "../api/state.js";
import family from "../api/family.js";
import { database } from "../server/auth.js";
import { blank } from "../js/core.js";

function requireCheck(ok, message) {
  if (!ok) throw Error(message);
}
async function telegram(method) {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Error(`Telegram ${method}: connection failed`);
  }
  const result = await response.json();
  requireCheck(response.ok && result.ok, `Telegram ${method}: authentication or API error`);
  return result.result;
}
function initData(id) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Release check" }),
  });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const key = createHmac("sha256", "WebAppData").update(process.env.TELEGRAM_BOT_TOKEN).digest();
  params.set("hash", createHmac("sha256", key).update(check).digest("hex"));
  return params.toString();
}
async function call(handler, raw, method = "GET", body) {
  const result = { code: 200, body: null,
    setHeader() {}, status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await handler({ method, headers: { "x-telegram-init-data": raw }, body }, result);
  return result;
}
async function verify() {
  requireCheck(process.env.TELEGRAM_BOT_TOKEN && process.env.SUPABASE_URL &&
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  "Required Production environment variables are missing");
  const bot = await telegram("getMe");
  requireCheck(bot.username === "prikormtreker_bot", "Token belongs to a different bot");
  console.log("Production check: Telegram token verified for @prikormtreker_bot");
  const menu = await telegram("getChatMenuButton");
  const menuUrl = menu.web_app?.url ? new URL(menu.web_app.url) : null;
  console.log("Production check: bot menu", menu.type, menuUrl ? menuUrl.origin + menuUrl.pathname : "");

  // A random synthetic ID near MAX_SAFE_INTEGER avoids real Telegram users.
  const user = 9_000_000_000_000_000 + randomInt(1_000_000_000);
  const raw = initData(user), marker = `release-check-${randomUUID()}`;
  let touched = false;
  try {
    const empty = await call(state, raw);
    requireCheck(empty.code === 200 && empty.body.owner === String(user) &&
      empty.body.data === null && empty.body.revision === 0, "Initial cloud read failed");
    const data = blank();
    data.child.name = marker;
    touched = true;
    const saved = await call(state, raw, "PUT", { data, revision: 0 });
    requireCheck(saved.code === 200 && saved.body.revision === 1, "Cloud write failed");
    const restored = await call(state, raw);
    requireCheck(restored.code === 200 && restored.body.revision === 1 &&
      restored.body.data?.child?.name === marker, "Cloud read-back failed");
    const conflict = await call(state, raw, "PUT", { data, revision: 0 });
    requireCheck(conflict.code === 409, "Cloud revision conflict protection failed");
    const group = await call(family, raw);
    requireCheck(group.code === 200 && group.body.isOwner && group.body.members.length === 0,
      "Family access read failed");
    const rejected = await call(state, "user=forged");
    requireCheck(rejected.code === 401, "Unsigned request was not rejected");
    console.log("Production check: signed API, cloud write/read, revision conflicts and family read passed");
  } finally {
    if (touched) {
      // Remove only this run's marked test record, even if a response was lost.
      const filter = `owner_id=eq.${user}&data->child->>name=eq.${encodeURIComponent(marker)}`;
      await database(`prikorm_diaries?${filter}`, { method: "DELETE" });
      const remaining = await database(`prikorm_diaries?${filter}&select=owner_id`);
      requireCheck(remaining.length === 0, "Test diary cleanup failed");
      console.log("Production check: temporary test diary removed");
    }
  }
}
if (process.env.VERCEL_ENV === "production") {
  try { await verify(); }
  catch (error) {
    // Error causes may contain request URLs with secrets. Never print stacks/causes.
    console.error("Production check failed:", error.message.replace(/\b\d+:[A-Za-z0-9_-]+/g, "[redacted]"));
    process.exitCode = 1;
  }
} else {
  console.log("Production credentials check skipped outside Production");
}

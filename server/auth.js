import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyTelegram(
  raw,
  token,
  now = Math.floor(Date.now() / 1000),
) {
  if (typeof raw !== "string" || raw.length > 16384 || !token)
    throw Error("Unauthorized");
  const p = new URLSearchParams(raw),
    hash = p.get("hash");
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) throw Error("Unauthorized");
  if (new Set(p.keys()).size !== [...p.keys()].length)
    throw Error("Unauthorized");
  p.delete("hash");
  const check = [...p.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  const expected = createHmac("sha256", key).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex")))
    throw Error("Unauthorized");
  const date = Number(p.get("auth_date"));
  if (!Number.isFinite(date) || now - date > 86400 || date - now > 60)
    throw Error("Expired");
  const user = JSON.parse(p.get("user") || "{}");
  if (!Number.isSafeInteger(user.id) || user.id <= 0)
    throw Error("Unauthorized");
  return String(user.id);
}
export function authenticate(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    !process.env.TELEGRAM_BOT_TOKEN ||
    !process.env.SUPABASE_URL ||
    !supabaseKey()
  ) {
    res.status(503).json({ error: "Cloud is not configured" });
    return null;
  }
  try {
    return verifyTelegram(
      req.headers["x-telegram-init-data"],
      process.env.TELEGRAM_BOT_TOKEN,
    );
  } catch {
    res.status(401).json({ error: "Reopen the mini app" });
    return null;
  }
}
function supabaseKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}
export async function database(path, options = {}) {
  const key = supabaseKey();
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      // Modern secret keys are not JWTs. Only legacy keys use Bearer auth.
      ...(key?.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/json",
      ...options.headers,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error(`Database ${r.status}`);
  return r.status === 204 ? null : r.json();
}
export async function ownerFor(user) {
  const rows = await database(
    `prikorm_members?user_id=eq.${user}&select=owner_id`,
  );
  return rows[0]?.owner_id || user;
}

import { randomBytes, createHash } from "node:crypto";
import { authenticate, database, ownerFor } from "../server/auth.js";
export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method))
    return res.status(405).json({ error: "Method not allowed" });
  const user = authenticate(req, res);
  if (!user) return;
  try {
    const owner = await ownerFor(user);
    if (req.method === "GET") {
      const members = await database(
        `prikorm_members?owner_id=eq.${owner}&select=user_id`,
      );
      return res.status(200).json({ owner, isOwner: owner === user, members });
    }
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    if (body.action === "invite") {
      if (owner !== user)
        return res.status(403).json({ error: "Only owner can invite" });
      const code = randomBytes(24).toString("hex"),
        hash = createHash("sha256").update(code).digest("hex");
      await database("prikorm_invites", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          owner_id: user,
          token_hash: hash,
          expires_at: new Date(Date.now() + 3600000).toISOString(),
        }),
      });
      return res.status(200).json({ code });
    }
    if (body.action === "join" && /^[a-f0-9]{48}$/.test(body.code || "")) {
      const result = await database("rpc/prikorm_join", {
        method: "POST",
        body: JSON.stringify({
          p_user: user,
          p_hash: createHash("sha256").update(body.code).digest("hex"),
        }),
      });
      return res.status(result ? 200 : 400).json({ joined: !!result });
    }
    if (body.action === "revoke" && owner === user) {
      await database(`prikorm_members?owner_id=eq.${user}`, {
        method: "DELETE",
      });
      await database(`prikorm_invites?owner_id=eq.${user}`, {
        method: "DELETE",
      });
      return res.status(200).json({ ok: true });
    }
    if (body.action === "leave" && owner !== user) {
      await database(`prikorm_members?user_id=eq.${user}`, {
        method: "DELETE",
      });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Invalid action" });
  } catch {
    return res.status(502).json({ error: "Cloud temporarily unavailable" });
  }
}

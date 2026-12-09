import { authenticate, database, ownerFor } from "../server/auth.js";
import { validBackup, migrate } from "../js/core.js";
export default async function handler(req, res) {
  if (!["GET", "PUT"].includes(req.method))
    return res.status(405).json({ error: "Method not allowed" });
  const user = authenticate(req, res);
  if (!user) return;
  try {
    const owner = await ownerFor(user);
    if (req.method === "GET") {
      const rows = await database(
        `prikorm_diaries?owner_id=eq.${owner}&select=data,revision`,
      );
      if (rows.length) return res.status(200).json({ ...rows[0], owner });
      // Legacy import is optional and is only read after verifying the signed Telegram user.
      if (process.env.PRIKORM_LEGACY_IMPORT === "true" && owner === user) {
        const old = await database(
          `user_data?telegram_id=eq.${user}&select=data`,
        );
        if (old[0]?.data) {
          const data = migrate(old[0].data);
          if (!validBackup(data)) throw Error("Invalid legacy diary");
          // Give the imported cloud copy a real revision before returning it.
          // Revision 0 would let an older local copy silently replace it.
          // The insert is atomic: another device may have imported or saved first.
          await database("rpc/prikorm_save", {
            method: "POST",
            body: JSON.stringify({ p_owner: owner, p_revision: 0, p_data: data }),
          });
          const imported = await database(
            `prikorm_diaries?owner_id=eq.${owner}&select=data,revision`,
          );
          if (!imported.length) throw Error("Legacy import failed");
          return res.status(200).json({ ...imported[0], owner, legacy: true });
        }
      }
      return res.status(200).json({ data: null, revision: 0, owner });
    }
    const { data, revision } =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    if (!validBackup(data) || !Number.isSafeInteger(revision) || revision < 0)
      return res.status(400).json({ error: "Invalid diary" });
    if (Buffer.byteLength(JSON.stringify(data)) > 3000000)
      return res.status(413).json({ error: "Diary exceeds cloud limit" });
    const result = await database("rpc/prikorm_save", {
      method: "POST",
      body: JSON.stringify({
        p_owner: owner,
        p_revision: revision,
        p_data: data,
      }),
    });
    if (result === null)
      return res.status(409).json({ error: "Revision conflict" });
    return res.status(200).json({ revision: result, owner });
  } catch {
    return res.status(502).json({ error: "Cloud temporarily unavailable" });
  }
}

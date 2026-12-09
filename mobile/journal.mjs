// Two alternating private files keep the previous valid snapshot if a write is interrupted.
export function createJournal(io, valid) {
  let sequence = 0;
  let pending = Promise.resolve();
  const names = ["prikorm-diary-a.json", "prikorm-diary-b.json"];
  return {
    async load() {
      const existing = await io.list();
      const candidates = [];
      let found = false;
      for (const name of names) {
        if (!existing.includes(name)) continue;
        found = true;
        try {
          const value = JSON.parse(await io.read(name));
          if (Number.isSafeInteger(value.sequence) && value.sequence > 0 && valid(value.snapshot)) candidates.push(value);
        } catch { /* The other slot may still hold the previous valid write. */ }
      }
      candidates.sort((a,b) => b.sequence-a.sequence);
      if (found && !candidates.length) throw Error("No readable diary snapshot");
      sequence = candidates[0]?.sequence || 0;
      return candidates[0]?.snapshot || null;
    },
    save(snapshot) {
      if (!valid(snapshot)) return Promise.reject(Error("Invalid diary snapshot"));
      // Capture the edit now, but advance the slot only after a successful write.
      // Repeated failed writes must never rotate onto the last good slot.
      const captured = JSON.stringify(snapshot);
      pending = pending.catch(() => {}).then(async () => {
        const next = sequence + 1;
        await io.write(names[next % 2], `{"sequence":${next},"snapshot":${captured}}`);
        sequence = next;
      });
      return pending;
    },
    flush() { return pending; }
  };
}

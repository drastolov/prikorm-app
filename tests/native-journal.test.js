import test from 'node:test';
import assert from 'node:assert/strict';
import { createJournal } from '../mobile/journal.mjs';
const valid = x => typeof x?.data?.marker === 'string';
test('native journal preserves the previous snapshot after an interrupted write', async () => {
  const files = new Map(); let fail = false;
  const io = { list: async()=>[...files.keys()], read: async p=>files.get(p), write:async(p,v)=>{files.set(p, fail ? '{broken' : v); if(fail) throw Error('disk full');} };
  const j = createJournal(io,valid); await j.load();
  await j.save({data:{marker:'first'}}); fail = true;
  await assert.rejects(j.save({data:{marker:'second'}}));
  await assert.rejects(j.save({data:{marker:'third'}}));
  assert.equal((await createJournal(io,valid).load()).data.marker, 'first');
});
test('native journal serializes edits and recovers after a failed write', async()=>{
  const files = new Map(); let writes=0;
  const io={list:async()=>[],read:async p=>files.get(p),write:async(p,v)=>{if(++writes===1)throw Error('interrupted');files.set(p,v)}};
  const j=createJournal(io,valid);
  const a=j.save({data:{marker:'old'}}); const b=j.save({data:{marker:'latest'}});
  await assert.rejects(a); await b; await j.flush();
  const loaded=await createJournal({...io,list:async()=>[...files.keys()]},valid).load();
  assert.equal(loaded.data.marker,'latest');
});
test('native journal does not silently replace an unreadable diary with an empty one',async()=>{
  const j=createJournal({list:async()=>['prikorm-diary-a.json'],read:async()=>'{broken'},valid);
  await assert.rejects(j.load(), /No readable/);
  await assert.rejects(j.save({}), /Invalid/);
});

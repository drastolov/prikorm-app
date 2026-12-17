import test from 'node:test';
import assert from 'node:assert/strict';
import { readTelegram } from '../scripts/telegram-read.mjs';

const ok = () => new Response(JSON.stringify({ok:true,result:{username:'test_bot'}}), {status:200});

test('release check recovers from a transient connection failure', async () => {
  let calls = 0; const delays = [];
  const value = await readTelegram('getMe', {token:'test-only', wait:async ms=>delays.push(ms),
    fetcher:async () => { if (++calls === 1) throw Error('network unavailable'); return ok(); }});
  assert.equal(value.username, 'test_bot');
  assert.equal(calls, 2);
  assert.deepEqual(delays, [500]);
});

test('release check retries server failures but never writes to Telegram', async () => {
  let calls = 0;
  await readTelegram('getChatMenuButton', {token:'test-only', wait:async()=>{}, fetcher:async (url,options)=>{
    assert.ok(url.endsWith('/getChatMenuButton'));assert.equal(options.method,'POST');assert.equal(options.cache,'no-store');
    return ++calls === 1 ? new Response('unavailable',{status:503}) : ok();
  }});
  assert.equal(calls, 2);
  await assert.rejects(readTelegram('setChatMenuButton',{fetcher:async()=>assert.fail('must not fetch')}),/Unsupported/);
});

test('release check fails immediately on an invalid token', async () => {
  let calls = 0;
  await assert.rejects(readTelegram('getMe',{token:'test-only',wait:async()=>assert.fail('must not wait'),
    fetcher:async()=>{calls++;return new Response('unauthorized',{status:401});}}),/authentication or API error/);
  assert.equal(calls, 1);
});

test('release check bounds retries and suppresses secret-bearing network errors', async () => {
  let calls = 0;
  await assert.rejects(readTelegram('getMe',{token:'private-test-value',wait:async()=>{},
    fetcher:async url=>{calls++;throw Error(url);}}),error=>{
      assert.equal(error.message,'Telegram getMe: connection failed after 3 attempts');
      assert.equal(error.cause, undefined);
      assert.ok(!String(error).includes('private-test-value'));
      return true;
    });
  assert.equal(calls,3);
});

test('release check does not mistake a failed or malformed API reply for success', async () => {
  for (const body of ['not json', JSON.stringify({ok:false})]) {
    await assert.rejects(readTelegram('getMe',{token:'test-only',wait:async()=>assert.fail('must not wait'),
      fetcher:async()=>new Response(body,{status:200})}),/API/);
  }
});

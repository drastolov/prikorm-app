import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureTelegramMenu} from '../scripts/telegram-menu.mjs';
import {APP_URL} from '../js/release.js';

test('Telegram entry points directly at the versioned diary and verifies the saved menu',async()=>{
  const calls=[];let menu={type:'web_app',text:'Мой дневник',web_app:{url:'https://prikorm-app.vercel.app/'}};
  const result=await ensureTelegramMenu({token:'synthetic',current:menu,fetcher:async(url,opts)=>{calls.push(url);assert.equal(opts.headers['Content-Type'],'application/x-www-form-urlencoded');menu=JSON.parse(new URLSearchParams(opts.body).get('menu_button'));return {ok:true,json:async()=>({ok:true,result:true})};},read:async(method)=>{assert.equal(method,'getChatMenuButton');return menu;}});
  assert.deepEqual(result,{updated:true,url:APP_URL});assert.equal(menu.text,'Мой дневник');assert.equal(menu.web_app.url,APP_URL);assert.equal(new URL(APP_URL).pathname,'/app');assert.ok(new URL(APP_URL).searchParams.has('ui'));assert.equal(calls.length,1);assert.ok(calls[0].endsWith('/setChatMenuButton'));
});
test('Telegram menu is not rewritten when already current',async()=>{
  const result=await ensureTelegramMenu({current:{type:'web_app',web_app:{url:APP_URL}},fetcher:()=>assert.fail('Unexpected write')});assert.equal(result.updated,false);
});
test('an older UI query still opens the current no-store diary without a bot settings rewrite',async()=>{
  for(const url of ['https://prikorm-app.vercel.app/app?ui=20261217-mobile','https://prikorm-app.vercel.app/app']){
    assert.deepEqual(await ensureTelegramMenu({current:{type:'web_app',web_app:{url}},fetcher:()=>assert.fail('Unexpected write')}),{updated:false,url});
  }
});
test('a landing page, another origin or embedded URL credentials cannot pass as the diary entry',async()=>{
  for(const url of ['https://prikorm-app.vercel.app/','https://example.org/app','https://someone@prikorm-app.vercel.app/app']){
    await assert.rejects(ensureTelegramMenu({token:'synthetic',current:{type:'web_app',web_app:{url}},fetcher:async()=>({ok:true,json:async()=>({ok:true})}),read:async()=>({type:'web_app',web_app:{url}}),wait:async()=>{}}),/read-back mismatch/);
  }
});
test('Telegram errors do not expose credentials and mismatched read-back cannot pass',async()=>{
  for(const fetcher of [async()=>{throw Error('secret-bearing URL');},async()=>({ok:false}),async()=>({ok:true,json:async()=>({ok:false})})]){
    await assert.rejects(ensureTelegramMenu({token:'synthetic',current:{},fetcher}),e=>e.message==='Telegram menu update failed');
  }
  await assert.rejects(ensureTelegramMenu({token:'synthetic',current:{},fetcher:async()=>({ok:true,json:async()=>({ok:true})}),read:async()=>({type:'default'}),wait:async()=>{}}),/read-back mismatch/);
});

test('menu verification tolerates delayed read-back without repeating the write',async()=>{
  let writes=0,reads=0;const delays=[];
  const result=await ensureTelegramMenu({token:'synthetic',current:{},fetcher:async()=>{writes++;return {ok:true,json:async()=>({ok:true})};},read:async()=>++reads<3?{type:'default'}:{type:'web_app',web_app:{url:APP_URL}},wait:async ms=>delays.push(ms)});
  assert.equal(result.updated,true);assert.equal(writes,1);assert.equal(reads,3);assert.deepEqual(delays,[500,1000]);
});

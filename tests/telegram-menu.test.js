import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureTelegramMenu} from '../scripts/telegram-menu.mjs';
import {APP_URL} from '../js/release.js';

test('Telegram entry points directly at the versioned diary and verifies the saved menu',async()=>{
  const calls=[];let menu={type:'web_app',text:'Мой дневник',web_app:{url:'https://prikorm-app.vercel.app/'}};
  const result=await ensureTelegramMenu({token:'synthetic',current:menu,fetcher:async(url,opts)=>{calls.push(url);menu=JSON.parse(opts.body).menu_button;return {ok:true,json:async()=>({ok:true,result:true})};},read:async(method)=>{assert.equal(method,'getChatMenuButton');return menu;}});
  assert.deepEqual(result,{updated:true,url:APP_URL});assert.equal(menu.text,'Мой дневник');assert.equal(menu.web_app.url,APP_URL);assert.equal(new URL(APP_URL).pathname,'/app');assert.ok(new URL(APP_URL).searchParams.has('ui'));assert.equal(calls.length,1);assert.ok(calls[0].endsWith('/setChatMenuButton'));
});
test('Telegram menu is not rewritten when already current',async()=>{
  const result=await ensureTelegramMenu({current:{type:'web_app',web_app:{url:APP_URL}},fetcher:()=>assert.fail('Unexpected write')});assert.equal(result.updated,false);
});
test('Telegram errors do not expose credentials and mismatched read-back cannot pass',async()=>{
  for(const fetcher of [async()=>{throw Error('secret-bearing URL');},async()=>({ok:false}),async()=>({ok:true,json:async()=>({ok:false})})]){
    await assert.rejects(ensureTelegramMenu({token:'synthetic',current:{},fetcher}),e=>e.message==='Telegram menu update failed');
  }
  await assert.rejects(ensureTelegramMenu({token:'synthetic',current:{},fetcher:async()=>({ok:true,json:async()=>({ok:true})}),read:async()=>({type:'default'})}),/read-back mismatch/);
});

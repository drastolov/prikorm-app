import { setTimeout as delay } from 'node:timers/promises';
import { APP_URL } from '../js/release.js';
import { readTelegram } from './telegram-read.mjs';

// Update only the existing bot's app-entry button. Never sends chat messages.
export async function ensureTelegramMenu({token,current,fetcher=fetch,read=readTelegram,wait=delay}={}) {
  if(current?.type==='web_app'&&current.web_app?.url===APP_URL)return {updated:false,url:APP_URL};
  let response,result;
  try {
    response=await fetcher(`https://api.telegram.org/bot${token}/setChatMenuButton`,{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(15000),cache:'no-store',
      body:new URLSearchParams({menu_button:JSON.stringify({type:'web_app',text:current?.text||'Открыть дневник',web_app:{url:APP_URL}})}).toString(),
    });
    if(response.ok)result=await response.json();
  } catch { throw Error('Telegram menu update failed'); }
  if(!response?.ok||!result?.ok)throw Error('Telegram menu update failed');
  let verified;
  for(let attempt=0;attempt<4;attempt++){
    if(attempt)await wait(500*2**(attempt-1));
    verified=await read('getChatMenuButton',{token,fetcher});
    if(verified.type==='web_app'&&verified.web_app?.url===APP_URL)return {updated:true,url:APP_URL};
  }
  let observed='different menu';
  try{const url=new URL(verified?.web_app?.url);if(url.origin==='https://prikorm-app.vercel.app')observed=url.pathname==='/'?'root entry':url.pathname==='/app'?'app entry with different version':'other path';}catch{}
  throw Error('Telegram menu read-back mismatch: '+observed);
}

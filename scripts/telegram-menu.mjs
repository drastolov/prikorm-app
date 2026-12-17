import { setTimeout as delay } from 'node:timers/promises';
import { APP_URL } from '../js/release.js';
import { readTelegram } from './telegram-read.mjs';

// The HTML entry is served no-store. A previous UI query still opens the current
// app; changing it for every stylesheet release needlessly rewrites bot settings.
function diaryEntry(menu) {
  if(menu?.type!=='web_app')return false;
  try {
    const url=new URL(menu.web_app?.url),expected=new URL(APP_URL);
    return url.origin===expected.origin&&url.pathname===expected.pathname&&!url.username&&!url.password;
  } catch { return false; }
}

// Update only the existing bot's app-entry button. Never sends chat messages.
export async function ensureTelegramMenu({token,current,fetcher=fetch,read=readTelegram,wait=delay}={}) {
  if(diaryEntry(current))return {updated:false,url:current.web_app.url};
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
    if(diaryEntry(verified))return {updated:true,url:verified.web_app.url};
  }
  let observed='different menu';
  try{const url=new URL(verified?.web_app?.url);if(url.origin==='https://prikorm-app.vercel.app')observed=url.pathname==='/'?'root entry':url.pathname==='/app'?'app entry with different version':'other path';}catch{}
  throw Error('Telegram menu read-back mismatch: '+observed);
}

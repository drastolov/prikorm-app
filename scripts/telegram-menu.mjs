import { APP_URL } from '../js/release.js';
import { readTelegram } from './telegram-read.mjs';

// Update only the existing bot's app-entry button. Never sends chat messages.
export async function ensureTelegramMenu({token,current,fetcher=fetch,read=readTelegram}={}) {
  if(current?.type==='web_app'&&current.web_app?.url===APP_URL)return {updated:false,url:APP_URL};
  let response,result;
  try {
    response=await fetcher(`https://api.telegram.org/bot${token}/setChatMenuButton`,{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
      body:JSON.stringify({menu_button:{type:'web_app',text:current?.text||'Открыть дневник',web_app:{url:APP_URL}}}),
    });
    if(response.ok)result=await response.json();
  } catch { throw Error('Telegram menu update failed'); }
  if(!response?.ok||!result?.ok)throw Error('Telegram menu update failed');
  const verified=await read('getChatMenuButton',{token,fetcher});
  if(verified.type!=='web_app'||verified.web_app?.url!==APP_URL)throw Error('Telegram menu read-back mismatch');
  return {updated:true,url:APP_URL};
}

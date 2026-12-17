// Runs only in the trusted Production build. Never prints credentials or diary data.
import { createHmac, randomInt, randomUUID } from "node:crypto";
import state from "../api/state.js";
import family from "../api/family.js";
import { database } from "../server/auth.js";
import { blank } from "../js/core.js";
import { readTelegram } from "./telegram-read.mjs";
import { ensureTelegramMenu } from "./telegram-menu.mjs";

function requireCheck(ok, message) {
  if (!ok) throw Error(message);
}
async function telegram(method) {
  return readTelegram(method, { token: process.env.TELEGRAM_BOT_TOKEN });
}
function initData(id) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Release check" }),
  });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const key = createHmac("sha256", "WebAppData").update(process.env.TELEGRAM_BOT_TOKEN).digest();
  params.set("hash", createHmac("sha256", key).update(check).digest("hex"));
  return params.toString();
}
async function call(handler, raw, method = "GET", body) {
  const result = { code: 200, body: null,
    setHeader() {}, status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await handler({ method, headers: { "x-telegram-init-data": raw }, body }, result);
  return result;
}
async function verify() {
  requireCheck(process.env.TELEGRAM_BOT_TOKEN && process.env.SUPABASE_URL &&
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  "Required Production environment variables are missing");
  const bot = await telegram("getMe");
  requireCheck(bot.username === "prikormtreker_bot", "Token belongs to a different bot");
  console.log("Production check: Telegram token verified for @prikormtreker_bot");
  console.log("Production check: separate Main Mini App",bot.has_main_web_app===true?"configured":"not configured");
  const menu = await telegram("getChatMenuButton");
  const menuUrl = menu.web_app?.url ? new URL(menu.web_app.url) : null;
  console.log("Production check: bot menu", menu.type, menuUrl ? menuUrl.origin + menuUrl.pathname : "");

  // A random synthetic ID near MAX_SAFE_INTEGER avoids real Telegram users.
  const user = 9_000_000_000_000_000 + randomInt(1_000_000_000);
  const raw = initData(user), marker = `release-check-${randomUUID()}`;
  let touched = false;
  try {
    const empty = await call(state, raw);
    requireCheck(empty.code === 200 && empty.body.owner === String(user) &&
      empty.body.data === null && empty.body.revision === 0, "Initial cloud read failed");
    const data = blank();
    data.child.name = marker;
    data.child.photo = "data:image/jpeg;base64,/9j/2Q==";
    data.settings.theme = "tiffany";
    data.guidance = { started:true, startDate:'2026-12-17', paused:false, skipDate:'',
      choices:{'2026-12-18':'pip-banana'}, deferred:{'3':'2026-12-19'}, shopping:{'pip-banana':'bought'} };
    data.logs = [{id:`${marker}-partial`,pids:['p1'],offeredPids:['p1','p124'],date:'2026-12-17',time:'12:00',
      reaction:'calm',symptoms:[],note:'',guided:true,guideStep:8,guideKind:'new',recipeId:'pip-cauliflower-egg'}];
    // Verify the new planner/shopping payload through the real API, using only this synthetic diary.
    data.journey = { id: marker, startDate: '2026-12-11', paused: false, shopping: { 'pip-hemp': 'have', 'w3-pip-rice': 'bought' } };
    data.plans = [{ id: `${marker}-plan`, journeyId: marker, day: 1, recipeId: 'pip-broccoli',
      title: 'Release check', date: '2026-12-11', time: '12:00', pids: ['p0', 'p157'], status: 'planned', logId: '' },
      {id:`${marker}-day21`,journeyId:marker,day:21,recipeId:'pip-breakfast-tacos',title:'Release day 21',date:'2026-12-31',time:'',pids:['p124','p7','p171','p51'],status:'planned',logId:''},
      {id:`${marker}-family`,journeyId:marker,day:19,extra:true,recipeId:'pip-antipasto',title:'Release family meal',date:'2026-12-29',time:'',pids:['p7','p171','p44','p131','p9'],status:'planned',logId:''}];
    touched = true;
    const saved = await call(state, raw, "PUT", { data, revision: 0 });
    requireCheck(saved.code === 200 && saved.body.revision === 1, "Cloud write failed");
    const restored = await call(state, raw);
    requireCheck(restored.code === 200 && restored.body.revision === 1 &&
      restored.body.data?.child?.name === marker && restored.body.data?.child?.photo === data.child.photo &&
      restored.body.data?.settings?.theme === "tiffany" && restored.body.data?.journey?.id === marker &&
      restored.body.data?.guidance?.choices?.['2026-12-18'] === 'pip-banana' &&
      restored.body.data?.guidance?.shopping?.['pip-banana'] === 'bought' &&
      restored.body.data?.logs?.[0]?.pids?.join(',') === 'p1' &&
      restored.body.data?.logs?.[0]?.offeredPids?.join(',') === 'p1,p124' &&
      restored.body.data?.journey?.shopping?.['pip-hemp'] === 'have' &&
      restored.body.data?.journey?.shopping?.['w3-pip-rice'] === 'bought' &&
      restored.body.data?.plans?.[1]?.day === 21 && restored.body.data?.plans?.[2]?.extra === true &&
      restored.body.data?.plans?.[0]?.recipeId === 'pip-broccoli' &&
      restored.body.data?.plans?.[0]?.pids?.join(',') === 'p0,p157', "Cloud read-back failed");
    const conflict = await call(state, raw, "PUT", { data, revision: 0 });
    requireCheck(conflict.code === 409, "Cloud revision conflict protection failed");
    const group = await call(family, raw);
    requireCheck(group.code === 200 && group.body.isOwner && group.body.members.length === 0,
      "Family access read failed");
    const rejected = await call(state, "user=forged");
    requireCheck(rejected.code === 401, "Unsigned request was not rejected");
    console.log("Production check: signed API, cloud write/read, revision conflicts and family read passed");
  } finally {
    if (touched) {
      // Remove only this run's marked test record, even if a response was lost.
      const filter = `owner_id=eq.${user}&data->child->>name=eq.${encodeURIComponent(marker)}`;
      await database(`prikorm_diaries?${filter}`, { method: "DELETE" });
      const remaining = await database(`prikorm_diaries?${filter}&select=owner_id`);
      requireCheck(remaining.length === 0, "Test diary cleanup failed");
      console.log("Production check: temporary test diary removed");
    }
  }
  const entry=await ensureTelegramMenu({token:process.env.TELEGRAM_BOT_TOKEN,current:menu});
  console.log("Production check: Telegram direct entry verified",entry.url,entry.updated?"updated":"unchanged");
}
if (process.env.VERCEL_ENV === "production") {
  try { await verify(); }
  catch (error) {
    // Error causes may contain request URLs with secrets. Never print stacks/causes.
    console.error("Production check failed:", error.message.replace(/\b\d+:[A-Za-z0-9_-]+/g, "[redacted]"));
    process.exitCode = 1;
  }
} else {
  console.log("Production credentials check skipped outside Production");
}

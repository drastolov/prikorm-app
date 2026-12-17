import { ageMonths, allergens, blocked, tasted, today, uuid } from './core.js';
import { WEEKS, STARTER_RECIPES, starterRecipe, shoppingList } from './journey.js';
import { shiftDate, validDay } from './planner.js';

// Sequence and serving instructions remain in the reviewed recipe modules.
// This is a scheduling heuristic, not an allergy diagnosis or a complete daily diet.
const introductions = [
  ['p0'], ['p52'], ['p1'], ['p86'], ['p130'], [], ['p48'], ['p124'], [], [],
  ['p35'], ['p7'], ['p127','p63'], ['p160'], [], ['p49','p84'], [], [], [], ['p131','p9'], ['p51'],
];
export const GUIDE_STEPS = WEEKS.flatMap(w => w.days.map(([recipeId, hint], i) => ({
  day: (w.number - 1) * 7 + i + 1, week: w.number, recipeId, hint,
  focus: introductions[(w.number - 1) * 7 + i],
})));
export const isUserPlan = p => !p.journeyId || p.userEdited || p.extra || p.recipeId !== GUIDE_STEPS[p.day-1]?.recipeId;
export const emptyGuidance = () => ({ started: false, startDate: '', paused: false, skipDate: '', choices: {}, deferred: {}, shopping: {} });
export function validGuidance(g) {
  const record = (x, check) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length <= 1000 && Object.entries(x).every(check);
  return !!(g && typeof g.started === 'boolean' && typeof g.paused === 'boolean' &&
    (g.startDate === '' || validDay(g.startDate)) && (!g.started || validDay(g.startDate)) &&
    (g.skipDate === '' || validDay(g.skipDate)) &&
    record(g.choices, ([date,id]) => validDay(date) && !!starterRecipe(id)) &&
    record(g.deferred, ([day,date]) => /^([1-9]|1\d|2[01])$/.test(day) && validDay(date)) &&
    record(g.shopping, ([id,value]) => /^[\w-]{1,100}$/.test(id) && ['have','bought'].includes(value)));
}
export function guideSettings(s) {
  return s.guidance || { ...emptyGuidance(), started: !!s.journey, startDate: s.journey?.startDate || '', paused: !!s.journey?.paused };
}
export function beginGuidance(s, date = today()) {
  const previous = guideSettings(s);
  s.guidance = { ...previous, started: true, startDate: previous.startDate || date, paused: false };
  return s.guidance;
}
export const actualLogs = (s, date = today()) => s.logs.filter(l => tasted(l) && (!l.date || l.date <= date));
export const knownIds = (s, date = today()) => new Set(actualLogs(s,date).flatMap(l => l.pids));
const daysBetween = (a,b) => Math.round((Date.parse(a+'T12:00:00Z') - Date.parse(b+'T12:00:00Z')) / 86400000);
// A walnut is not a cashew, and wheat is not every gluten-containing grain.
const allergenKey = (p, group) => ['treenut','fish','shell','gluten'].includes(group) ? `${group}:${p.id}` : group;
const keysFor = p => allergens(p).map(g => allergenKey(p,g));
export function newAllergenKeys(s, products, pids, date = today()) {
  const known = knownIds(s,date), keys = new Set(products.filter(p => known.has(p.id)).flatMap(keysFor));
  return [...new Set(products.filter(p => pids.includes(p.id)).flatMap(keysFor))].filter(k => !keys.has(k));
}
export function allergenRepeats(s, products, date = today()) {
  const logs = actualLogs(s,date), groups = new Map();
  for (const p of products) {
    if (blocked(s,p,products)) continue;
    const history = logs.filter(l => l.pids.includes(p.id));
    if (!history.length) continue;
    for (const group of allergens(p)) {
      const key = allergenKey(p,group), item = groups.get(key) || { key, group, foods: [], dates: new Set() };
      item.foods.push(p);
      history.filter(l => l.date && validDay(l.date)).forEach(l => item.dates.add(l.date));
      groups.set(key,item);
    }
  }
  return [...groups.values()].map(item => {
    const dates = [...item.dates].sort(), last = dates.at(-1) || null;
    const count = dates.filter(d => d > shiftDate(date,-7) && d <= date).length;
    const days = last ? daysBetween(date,last) : null;
    return { ...item, dates, last, days, count, due: days !== null && days >= 3 && count < 2 };
  }).sort((a,b) => Number(b.due)-Number(a.due) || (b.days ?? -1)-(a.days ?? -1));
}
function recipeAllowed(s, products, r, date) {
  return r && r.pids.every(id => {
    const p = products.find(p => p.id === id);
    return p && !blocked(s,p,products) && (!p.restricted || ageMonths(s.child.birth,new Date(date+'T12:00:00')) >= 12);
  }) && newAllergenKeys(s,products,r.pids,date).length <= 1;
}
function linkedStep(s, log) {
  if (Number.isInteger(log.guideStep)) return log.guideStep;
  return s.plans.find(p => p.logId === log.id && p.journeyId && !p.extra)?.day;
}
export function guideProgress(s, products, date = today()) {
  const known = knownIds(s,date), logs = actualLogs(s,date), settings = guideSettings(s);
  const firstDate = id => logs.filter(l=>l.pids.includes(id)).map(l=>l.date || '').sort()[0] || '';
  const usedManualLogs = new Set();
  // Banana is an explicit alternative to mango in the supplied first-week menu.
  const covered = id => known.has(id) || (id === 'p52' && known.has('p50'));
  const lastKnownIntroduction = Math.max(0,...GUIDE_STEPS.filter(x => x.focus.length && x.focus.every(covered)).map(x => x.day));
  const steps = GUIDE_STEPS.map(step => {
    const essential=starterRecipe(step.recipeId).pids.filter(id=>products.find(p=>p.id===id)?.cat!=='spice');
    const firstMealDate=essential.map(firstDate).sort().at(-1) || '';
    const manualRepeat=!step.focus.length && logs.filter(l=>!linkedStep(s,l) && l.date && l.date>=settings.startDate &&
      l.date>firstMealDate && !usedManualLogs.has(l.id) && essential.every(id=>l.pids.includes(id)))
      .sort((a,b)=>a.date.localeCompare(b.date))[0];
    if(manualRepeat)usedManualLogs.add(manualRepeat.id);
    const done = step.focus.length ? step.focus.every(covered) :
      logs.some(l => linkedStep(s,l) === step.day && l.guideKind !== 'dependency' &&
        essential.every(id=>l.pids.includes(id) || (id==='p52' && l.pids.includes('p50')))) || !!manualRepeat || lastKnownIntroduction > step.day;
    const r = starterRecipe(step.recipeId);
    const restricted = r.pids.some(id => { const p = products.find(p => p.id === id); return !p || blocked(s,p,products); });
    const deferred = !!settings.deferred[step.day] && settings.deferred[step.day] >= date;
    return { ...step, done, restricted, deferred };
  });
  const firsts = new Map();
  for (const l of logs) for (const id of l.pids) {
    if (!firsts.has(id) || !l.date || (firsts.get(id) && l.date < firsts.get(id))) firsts.set(id,l.date);
  }
  return { steps, known: products.filter(p => known.has(p.id)), completed: steps.filter(x=>x.done).length,
    newThisWeek: [...firsts.values()].filter(d => d && d > shiftDate(date,-7)).length,
    repeats: allergenRepeats(s,products,date) };
}
function fromRecipe(r, step, kind, reason) {
  return { recipeId:r.id, title:r.name, pids:[...r.pids], emoji:r.emoji, step:step?.day || 0,
    week:step?.week || 1, kind, reason, hint:GUIDE_STEPS.find(x=>x.recipeId===r.id)?.hint || 'У знакомого вкуса — ещё один выход на сцену.' };
}
function selectRecipe(s, products, step, date) {
  let r = starterRecipe(step.recipeId), known = knownIds(s,date);
  if (r.pids.includes('p52') && known.has('p50') && !known.has('p52') && step.day <= 7) r=starterRecipe('pip-banana');
  const missingPrior = r.pids.filter(id => !known.has(id) && !step.focus.includes(id) && products.find(p=>p.id===id)?.cat !== 'spice');
  // Before a combination, recover an earlier missed introduction using its original recipe.
  for (const id of missingPrior) {
    const earlier = GUIDE_STEPS.find(x => x.day < step.day && x.focus.includes(id));
    if (earlier) {
      const intro = starterRecipe(earlier.recipeId);
      if (recipeAllowed(s,products,intro,date)) return fromRecipe(intro,step,'dependency','Сначала познакомимся с пропущенным ингредиентом. Затем вернёмся к сочетанию.');
    }
  }
  if (!recipeAllowed(s,products,r,date)) return null;
  return fromRecipe(r,step,step.focus.some(id=>!known.has(id))?'new':'familiar',
    step.focus.some(id=>!known.has(id))?'Следующее знакомство в вашем маршруте. Уже съеденные продукты учтены.':'Повторяем знакомое и пробуем сочетания.');
}
function repeatMeal(s, products, repeat, date) {
  const known=knownIds(s,date), pids=repeat.foods.map(p=>p.id);
  const r=STARTER_RECIPES.find(r => !r.family && r.pids.some(id=>pids.includes(id)) &&
    r.pids.every(id=>known.has(id)) && recipeAllowed(s,products,r,date));
  const reason=`Вспомним знакомый аллерген: последняя съеденная проба ${repeat.last.split('-').reverse().join('.')}.`;
  if (r) return { ...fromRecipe(r,null,'repeat',reason), repeatKey:repeat.key };
  const p=repeat.foods[0];
  return { title:p.name, pids:[p.id], emoji:p.em, recipeId:'', step:0, week:1, kind:'repeat', repeatKey:repeat.key, reason,
    hint:'Повтор — это тоже маленькое открытие.' };
}
export function nextGuidance(s, products, date = today(), { preview = false } = {}) {
  const settings=guideSettings(s), progress=guideProgress(s,products,date);
  if (!settings.started) return { status:'start', progress };
  if (!s.settings.ready || (ageMonths(s.child.birth,new Date(date+'T12:00:00')) ?? 0) < 6) return { status:'readiness', progress };
  if (settings.paused) return { status:'paused', progress };
  if (settings.startDate > date) return { status:'scheduled', date:settings.startDate, progress };
  if (!preview && (settings.skipDate === date || s.logs.some(l=>l.date===date))) return { status:'recorded', progress };
  const manual=s.plans.filter(p=>p.status==='planned' && p.date===date && isUserPlan(p)).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))[0];
  if (manual) return { status:'meal', progress, meal:{ title:manual.title, pids:[...manual.pids], recipeId:manual.recipeId || '',
    emoji:'🥣', step:manual.journeyId ? manual.day : 0, week:Math.ceil((manual.day||1)/7), kind:'manual', planId:manual.id,
    restricted:manual.pids.some(id=>!products.find(p=>p.id===id)||blocked(s,products.find(p=>p.id===id),products)),
    reason:'Вы запланировали это блюдо на сегодня.', hint:'У шефа сегодня свой план. Поддерживаю.' } };
  const step=progress.steps.find(x=>!x.done && !x.restricted && !x.deferred);
  const choice=settings.choices[date], chosen=starterRecipe(choice);
  if (chosen && recipeAllowed(s,products,chosen,date)) return {status:'meal',progress,meal:fromRecipe(chosen,step,'choice','Вы выбрали это блюдо. Следующий шаг учтёт результат.')};
  const due=progress.repeats.find(x=>x.due);
  if (due) return {status:'meal',progress,meal:repeatMeal(s,products,due,date)};
  if (!step) return {status:progress.completed===GUIDE_STEPS.length?'complete':'restricted',progress};
  const meal=selectRecipe(s,products,step,date);
  return meal?{status:'meal',meal,progress}:{status:'restricted',progress};
}
export function recordGuidance(s, products, meal, reaction, eaten = meal.pids, now = new Date()) {
  if (!['calm','loved','refused','explored'].includes(reaction) || s.logs.length>=50000) return null;
  const current=nextGuidance(s,products,today(now));
  if (current.status!=='meal' || current.meal.recipeId!==meal.recipeId || current.meal.step!==meal.step ||
    current.meal.pids.join(',')!==meal.pids.join(',') || current.meal.planId!==meal.planId) return null;
  const pids=tasted({reaction}) ? [...new Set(eaten)].filter(id=>meal.pids.includes(id)) : [...meal.pids];
  if (!pids.length) return null;
  const log={id:uuid(),pids,offeredPids:[...meal.pids],date:today(now),time:now.toTimeString().slice(0,5),
    reaction,symptoms:[],note:'',observationChecked:false,guided:true,guideStep:meal.step,
    guideKind:meal.kind,recipeId:meal.recipeId,planId:meal.planId || ''};
  s.logs.push(log);
  if (meal.planId) { const p=s.plans.find(p=>p.id===meal.planId);if(p){p.status='done';p.logId=log.id;} }
  return log;
}
export function guideAlternatives(s,products,date=today()) {
  const known=knownIds(s,date), current=nextGuidance(s,products,date).meal;
  const preferred=current?.pids.includes('p52')?'pip-banana':current?.recipeId==='pip-beans'?'pip-beans-cauliflower':'';
  return STARTER_RECIPES.filter(r=>!r.family && r.pids.join(',')!==current?.pids.join(',') && recipeAllowed(s,products,r,date))
    .map((r,index)=>({r,index,unknown:r.pids.filter(id=>!known.has(id) && products.find(p=>p.id===id)?.cat!=='spice').length}))
    .sort((a,b)=>Number(b.r.id===preferred)-Number(a.r.id===preferred) || a.unknown-b.unknown || a.index-b.index).slice(0,5).map(x=>x.r);
}
export function guideForecast(s,products,date=today(),days=7) {
  const copy=structuredClone(s), result=[];
  for(let i=0;i<days;i++) {
    const day=shiftDate(date,i), next=nextGuidance(copy,products,day);
    if(next.status!=='meal')continue;
    result.push({...next.meal,date:day});
    recordGuidance(copy,products,next.meal,'calm',next.meal.pids,new Date(day+'T12:00:00'));
  }
  return result;
}
export function guideShopping(s,products,date=today()) {
  const meals=guideForecast(s,products,date), seen=new Set(meals.map(m=>m.planId).filter(Boolean));
  const manual=s.plans.filter(p=>p.status==='planned' && isUserPlan(p) && p.date>=date && p.date<shiftDate(date,7) && !seen.has(p.id));
  const id='guide-shopping';
  const plans=[...meals,...manual].map((m,i)=>({...m,id:'shopping-'+i,journeyId:id,day:1,status:'planned'}));
  return shoppingList({...s,plans,journey:{id,shopping:guideSettings(s).shopping}},products,1);
}

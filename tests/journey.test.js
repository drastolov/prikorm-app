import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, migrate, validBackup, status, today, removeLog } from '../js/core.js';
import { PRODUCTS } from '../js/data.js';
import { shiftDate, completePlan } from '../js/planner.js';
import { startJourney, journeyPlans, nextJourneyPlan, moveJourney, shoppingList, starterEligibility, validJourney, starterRecipe, recipePids, recipeNutrition, WEEK, WEEKS, STARTER_RECIPES, addJourneyWeek, addFamilyMeal, weekStartDate, weekPlans, newRecipeAllergens } from '../js/journey.js';
import { nutrientKeys, NUTRIENTS } from '../js/nutrition.js';
import { createJourneyUI } from '../js/journey-ui.js';
const ready = () => { const s=blank();s.child.birth='2020-01-01';s.settings.ready=true;return s; };
const create = () => {const s=ready();assert.ok(startJourney(s,PRODUCTS));return s;};
test('starting the week is explicit and idempotent; existing diary and manual plans survive',()=>{
  const s=ready();s.logs=[{id:'old',date:null,time:'',pids:['p1'],reaction:'calm',symptoms:[],note:''}];
  s.plans=[{id:'manual',date:today(),time:'',title:'Мой план',pids:['p1'],status:'planned',logId:''}];
  assert.ok(startJourney(s,PRODUCTS));assert.equal(startJourney(s,PRODUCTS),false);
  assert.equal(s.plans.length,8);assert.equal(s.logs.length,1);
  assert.deepEqual(journeyPlans(s).map(p=>p.day),[1,2,3,4,5,6,7]);
  assert.equal(journeyPlans(s)[6].date,shiftDate(today(),6));
});
test('age, readiness, restrictions, invalid date and invalid time block automatic setup',()=>{
  for(const change of [s=>s.child.birth='',s=>s.child.birth=today(),s=>s.settings.ready=false,s=>s.logs=[{id:'observation',pids:['p0'],date:null,symptoms:['rash'],reaction:'calm'}]]) {
    const s=ready();change(s);assert.ok(starterEligibility(s,PRODUCTS));assert.equal(startJourney(s,PRODUCTS),false);assert.equal(s.plans.length,0);
  }
  assert.equal(startJourney(ready(),PRODUCTS,'2026-02-31'),false);
  assert.equal(startJourney(ready(),PRODUCTS,today(),'25:99'),false);
});
test('week and shopping survive backup, migration and server validation; legacy data still loads',()=>{
  const s=create();s.journey.shopping['pip-oats']='have';
  const copy=migrate(JSON.parse(JSON.stringify(s)));
  assert.ok(validBackup(copy));assert.deepEqual(copy.journey,s.journey);assert.deepEqual(copy.plans,s.plans);
  const old=blank();delete old.journey;assert.ok(validBackup(old));assert.equal(migrate(old).journey,null);
  for(const malformed of [{...s.journey,id:undefined},{...s.journey,shopping:[]},{...s.journey,paused:'yes'},{...s.journey,shopping:{'bad':true}}]) assert.equal(validJourney(malformed),false);
  s.plans[0].day=99;assert.equal(validBackup(s),false);
});
test('postponement shifts only pending stages, preserving completed diary and independent plans',()=>{
  const s=create(),first=nextJourneyPlan(s);const row=completePlan(s,first.id,'calm');
  const second=nextJourneyPlan(s);const before=journeyPlans(s).map(p=>p.date);
  assert.ok(moveJourney(s,second.id,shiftDate(second.date,4)));
  assert.equal(journeyPlans(s)[0].date,before[0]);assert.equal(s.logs[0].date,row.date);
  assert.equal(journeyPlans(s)[6].date,shiftDate(before[6],4));
  assert.equal(moveJourney(s,first.id,shiftDate(today(),2)),false);
});
test('paused or out-of-order stage cannot create a diary entry; deleting a result reopens its stage',()=>{
  let s=create();const ps=journeyPlans(s);
  ps.forEach(p=>p.date=today());s.journey.paused=true;assert.equal(completePlan(s,ps[0].id,'calm'),null);
  s.journey.paused=false;assert.equal(completePlan(s,ps[1].id,'calm'),null);
  const row=completePlan(s,ps[0].id,'calm');assert.ok(row);assert.equal(s.logs.length,1);
  s=removeLog(s,row.id);assert.equal(nextJourneyPlan(s).id,ps[0].id);
});
test('sensory exploration is recorded but not counted as eaten; old meh records retain their meaning',()=>{
  const s=create();completePlan(s,nextJourneyPlan(s).id,'explored');assert.equal(status(s,'p0'),'learning');
  s.logs.push({id:'legacy',pids:['p1'],date:null,reaction:'meh',symptoms:[]});assert.equal(status(s,'p1'),'tried');
});
test('book menu has daily variety, optional repeats, and no mandatory three-day blocks',()=>{
  const s=create();
  assert.deepEqual(journeyPlans(s).map(p=>p.pids),[['p0'],['p52'],['p1'],['p86'],['p0','p130','p171'],['p52'],['p48']]);
  assert.deepEqual(WEEK.map(([id])=>starterRecipe(id).page),[18,19,20,21,22,23,24]);
  assert.equal(new Set(journeyPlans(s).slice(0,5).map(p=>p.recipeId)).size,5);
});
test('shopping sums separate fruit and optional ingredients while sharing pantry purchases',()=>{
  const s=create();let list=shoppingList(s,PRODUCTS);
  assert.equal(list.length,7);assert.equal(list.find(x=>x.id==='pip-mango').quantity,2);
  assert.equal(list.find(x=>x.id==='pip-broccoli').quantity,1);
  assert.ok(!list.some(x=>x.id==='pip-hemp'));
  s.journey.shopping['pip-broccoli']='bought';
  const ps=journeyPlans(s);
  ps[0].pids=recipePids(starterRecipe(ps[0].recipeId),['p157','p171']);
  ps[2].pids=recipePids(starterRecipe(ps[2].recipeId),['p157']);
  ps[5].pids=recipePids(starterRecipe(ps[5].recipeId),['p86']);
  list=shoppingList(s,PRODUCTS);
  assert.equal(list.find(x=>x.id==='pip-hemp').quantity,6);
  assert.equal(list.find(x=>x.id==='pip-oil').quantity,5);
  assert.equal(list.find(x=>x.id==='pip-oats').quantity,1);
  assert.equal(list.find(x=>x.id==='pip-broccoli').status,'bought');
  ps[5].recipeId='pip-banana';ps[5].pids=['p50'];
  list=shoppingList(s,PRODUCTS);assert.equal(list.find(x=>x.id==='pip-mango').quantity,1);
  ps[5].recipeId='';ps[5].pids=['p12'];assert.ok(shoppingList(s,PRODUCTS).some(x=>x.id==='p12'));
});
test('optional ingredients are recorded only when selected and survive backup',()=>{
  const s=create(),p=nextJourneyPlan(s),r=starterRecipe(p.recipeId);
  p.pids=recipePids(r,['p157','unknown']);
  assert.deepEqual(p.pids,['p0','p157']);
  assert.ok(recipeNutrition(r,p.pids).includes('omega3'));
  assert.ok(!recipeNutrition(r,r.pids).includes('iron'));
  const copy=migrate(JSON.parse(JSON.stringify(s)));assert.ok(validBackup(copy));
  const log=completePlan(copy,p.id,'calm');assert.deepEqual(log.pids,['p0','p157']);
  assert.equal(status(copy,'p171'),'new');
});
test('nutrition tags use known products, retain omega forms and do not call plain oats iron-fortified',()=>{
  assert.deepEqual(nutrientKeys('custom'),[]);assert.ok(!nutrientKeys('p86').includes('iron'));
  assert.ok(nutrientKeys('p114').includes('omega3'));assert.ok(nutrientKeys('p162').includes('omega6'));
  for(const p of PRODUCTS)for(const key of nutrientKeys(p.id))assert.ok(NUTRIENTS[key].source.startsWith('https://'));
});
test('recipe additions affect the selected day only, even when two days share a recipe',()=>{
  const s=create(),ps=journeyPlans(s),r=starterRecipe('pip-broccoli');
  ps[6].recipeId=r.id;ps[6].pids=[...r.pids];ps[6].title=r.name;
  const ui=createJourneyUI({getState:()=>s,products:()=>PRODUCTS,btn:()=>'',modal:()=>{},save:()=>true,close:()=>{},toast:()=>{},fmt:x=>x,nutritionBadges:()=>''});
  ui.actions['recipe-option'](`${r.id}:p157:${ps[6].id}`);
  assert.deepEqual(ps[0].pids,['p0']);assert.deepEqual(ps[6].pids,['p0','p157']);
  ps[6].status='done';
  ui.actions['recipe-option'](`${r.id}:p171:${ps[6].id}`);
  assert.deepEqual(ps[6].pids,['p0','p157']);
  ui.actions['recipe-option'](`${r.id}:p171:missing-plan`);
  assert.deepEqual(ps[0].pids,['p0']);
});

test('weeks two and three append without changing existing plans, diary or shopping',()=>{
  const s=create();const first=nextJourneyPlan(s);completePlan(s,first.id,'calm');s.journey.shopping['pip-oats']='have';
  const existing=structuredClone(s.plans),logs=structuredClone(s.logs),journeyId=s.journey.id;
  assert.ok(addJourneyWeek(s,PRODUCTS,2,weekStartDate(s),'12:15'));
  assert.ok(addJourneyWeek(s,PRODUCTS,3,weekStartDate(s),'12:15'));
  assert.deepEqual(s.plans.slice(0,7),existing);assert.deepEqual(s.logs,logs);assert.equal(s.journey.id,journeyId);
  assert.deepEqual(journeyPlans(s).map(p=>p.day),Array.from({length:21},(_,i)=>i+1));
  assert.equal(weekPlans(s,2)[0].date,shiftDate(today(),7));assert.equal(weekPlans(s,3)[6].date,shiftDate(today(),20));
  assert.equal(addJourneyWeek(s,PRODUCTS,2),false);assert.equal(addJourneyWeek(s,PRODUCTS,4),false);
  const copy=migrate(JSON.parse(JSON.stringify(s)));assert.ok(validBackup(copy));assert.deepEqual(copy.plans,s.plans);
});
test('a later week may start independently but cannot overlap or be inserted behind a later week',()=>{
  const s=ready();assert.ok(addJourneyWeek(s,PRODUCTS,2,today()));
  assert.equal(nextJourneyPlan(s).day,8);assert.equal(addJourneyWeek(s,PRODUCTS,3,today()),false);
  assert.equal(addJourneyWeek(s,PRODUCTS,1,weekStartDate(s)),false);
  assert.equal(addJourneyWeek(s,PRODUCTS,3,weekStartDate(s),'25:00'),false);
  assert.ok(addJourneyWeek(s,PRODUCTS,3));
  const dates=journeyPlans(s).map(p=>p.date);assert.ok(moveJourney(s,nextJourneyPlan(s).id,shiftDate(today(),3)));
  assert.deepEqual(journeyPlans(s).map(p=>p.date),dates.map(d=>shiftDate(d,3)));
});
test('weekly shopping is isolated and includes actual optional ingredients and fresh preparations',()=>{
  const s=create();s.journey.shopping['pip-oats']='have';addJourneyWeek(s,PRODUCTS,2);addJourneyWeek(s,PRODUCTS,3);
  let second=shoppingList(s,PRODUCTS,2),third=shoppingList(s,PRODUCTS,3);
  assert.equal(second.find(i=>i.id==='w2-pip-oats').status,'');assert.equal(second.find(i=>i.id==='w2-pip-eggs').quantity,9);
  assert.ok(!second.some(i=>i.id.includes('rice')));assert.ok(third.some(i=>i.id==='w3-pip-rice'));
  s.journey.shopping['w2-pip-oats']='bought';assert.equal(shoppingList(s,PRODUCTS,3).find(i=>i.id==='w3-pip-oats').status,'');
  const hummus=weekPlans(s,2).find(p=>p.recipeId==='pip-cauliflower-hummus');hummus.pids.push('p175');
  assert.equal(shoppingList(s,PRODUCTS,2).find(i=>i.id==='w2-pip-cumin').quantity,2);
  assert.ok(!shoppingList(s,PRODUCTS,3).some(i=>i.id.includes('cumin')));
});
test('planned, refused and explored allergens remain new; actual eaten ingredients count by group',()=>{
  const s=ready();addJourneyWeek(s,PRODUCTS,3);const ids=starterRecipe('pip-cauliflower-omelet-pear').pids;
  assert.deepEqual(newRecipeAllergens(s,PRODUCTS,ids),['egg','peanut']);
  s.logs.push({pids:['p124'],reaction:'explored'},{pids:['p160'],reaction:'refused'});
  assert.deepEqual(newRecipeAllergens(s,PRODUCTS,ids),['egg','peanut']);
  s.logs.push({pids:['p124'],reaction:'calm'});assert.deepEqual(newRecipeAllergens(s,PRODUCTS,ids),['peanut']);
});
test('optional family lunch is a separate day-19 entry; adult food is never logged for baby',()=>{
  const s=ready();addJourneyWeek(s,PRODUCTS,3);const before=shoppingList(s,PRODUCTS,3).find(i=>i.id==='w3-pip-pepper').quantity;
  assert.ok(addFamilyMeal(s,PRODUCTS));assert.equal(addFamilyMeal(s,PRODUCTS),false);
  const lunches=weekPlans(s,3).filter(p=>p.day===19);assert.equal(lunches.length,2);assert.equal(lunches[1].extra,true);
  assert.ok(validBackup(migrate(JSON.parse(JSON.stringify(s)))));
  assert.equal(shoppingList(s,PRODUCTS,3).find(i=>i.id==='w3-pip-pepper').quantity,before+2);
  assert.ok(!lunches[1].pids.includes('p147'));assert.ok(!lunches[1].pids.includes('p47'));
  for(const p of s.plans)p.date=today();assert.equal(completePlan(s,lunches[1].id,'calm'),null);
  for(const p of journeyPlans(s).filter(p=>p.day<=19&&!p.extra))assert.ok(completePlan(s,p.id,'calm'));
  const log=completePlan(s,lunches[1].id,'calm');assert.deepEqual(log.pids,starterRecipe('pip-antipasto').pids);
});
test('all three weeks have complete recipes with real product IDs and distinct day menus',()=>{
  assert.equal(WEEKS.length,3);assert.equal(new Set(STARTER_RECIPES.map(r=>r.id)).size,24);
  for(const w of WEEKS){assert.equal(w.days.length,7);for(const [id,hint] of w.days){const r=starterRecipe(id);assert.ok(r&&hint);assert.ok(r.steps.length>=3);}}
  for(const r of STARTER_RECIPES){for(const id of recipePids(r,r.options.map(o=>o.pid)))assert.ok(PRODUCTS.some(p=>p.id===id),r.id+':'+id);}
  assert.ok(!starterRecipe('pip-cauliflower-hummus').pids.includes('p159'));
  assert.match(starterRecipe('pip-pear-rice-peanut').storage,/24 часов/);
});
test('week navigation renders source-free parent screens and rice/allergen conditions',()=>{
  const s=ready();let html='';const ui=createJourneyUI({getState:()=>s,products:()=>PRODUCTS,btn:(label,action,id)=>`<button data-action="${action}" data-id="${id}">${label}</button>`,modal:(_title,body)=>{html=body;},save:()=>true,close:()=>{},toast:()=>{},fmt:x=>x,nutritionBadges:()=>''});
  for(const w of WEEKS){ui.actions['journey-preview'](String(w.number));assert.doesNotMatch(html,/Solid Starts|First 100 Days|из книги/i);assert.match(html,new RegExp(w.title));}
  ui.actions['starter-recipe']('pip-cauliflower-omelet-pear');assert.match(html,/Два новых аллергена/);
  ui.actions['starter-recipe']('pip-pear-rice-peanut');assert.match(html,/не дольше 24 часов/);
  ui.actions['recipe-week']('2');assert.match(ui.recipeShelf(),/Омлет с брокколи/);assert.doesNotMatch(ui.recipeShelf(),/Груша с рисовой кашей/);
  for(const r of STARTER_RECIPES){ui.actions['starter-recipe'](r.id);assert.doesNotMatch(html,/Solid Starts|First 100 Days|из книги/i);}
});

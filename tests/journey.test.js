import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, migrate, validBackup, status, today, removeLog } from '../js/core.js';
import { PRODUCTS } from '../js/data.js';
import { shiftDate, completePlan } from '../js/planner.js';
import { startJourney, journeyPlans, nextJourneyPlan, moveJourney, shoppingList, starterEligibility, validJourney, starterRecipe, recipePids, recipeNutrition, WEEK } from '../js/journey.js';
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
  assert.equal(list.find(x=>x.id==='pip-oil').quantity,1);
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, migrate, validBackup, status, today, removeLog } from '../js/core.js';
import { PRODUCTS } from '../js/data.js';
import { shiftDate, completePlan } from '../js/planner.js';
import { startJourney, journeyPlans, nextJourneyPlan, moveJourney, shoppingList, starterEligibility, validJourney } from '../js/journey.js';
import { nutrientKeys, NUTRIENTS } from '../js/nutrition.js';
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
  const s=create();completePlan(s,nextJourneyPlan(s).id,'explored');assert.equal(status(s,'p86'),'learning');
  s.logs.push({id:'legacy',pids:['p1'],date:null,reaction:'meh',symptoms:[]});assert.equal(status(s,'p1'),'tried');
});
test('shopping deduplicates repetitions and updates after substitutions without losing checked items',()=>{
  const s=create();assert.equal(shoppingList(s,PRODUCTS).length,3);s.journey.shopping['pip-broccoli']='bought';
  const last=journeyPlans(s)[6];last.recipeId='pip-broccoli';last.pids=['p0'];
  const list=shoppingList(s,PRODUCTS);assert.equal(list.length,2);assert.equal(list.find(x=>x.id==='pip-broccoli').status,'bought');
  last.recipeId='';last.pids=['p1'];assert.ok(shoppingList(s,PRODUCTS).some(x=>x.id==='p1'));
});
test('nutrition tags use known products, retain omega forms and do not call plain oats iron-fortified',()=>{
  assert.deepEqual(nutrientKeys('custom'),[]);assert.ok(!nutrientKeys('p86').includes('iron'));
  assert.ok(nutrientKeys('p114').includes('omega3'));assert.ok(nutrientKeys('p162').includes('omega6'));
  for(const p of PRODUCTS)for(const key of nutrientKeys(p.id))assert.ok(NUTRIENTS[key].source.startsWith('https://'));
});

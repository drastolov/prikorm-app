import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,migrate,validBackup,removeLog,daysSince} from '../js/core.js';
import {PRODUCTS} from '../js/data.js';
import {shiftDate} from '../js/planner.js';
import {beginGuidance,nextGuidance,recordGuidance,guideProgress,allergenRepeats,newAllergenKeys,guideForecast,guideShopping,guideAlternatives} from '../js/guidance.js';
import {createGuidanceUI} from '../js/guidance-ui.js';
const date='2026-12-17', now=new Date(date+'T12:00:00');
const ready=()=>{const s=blank();s.child.birth='2026-05-01';s.settings.ready=true;beginGuidance(s,date);return s;};
const log=(s,pids,d=date,reaction='calm',symptoms=[])=>s.logs.push({id:'log-'+s.logs.length,pids,date:d,time:'12:00',reaction,symptoms,note:''});
const next=(s,d=date)=>nextGuidance(s,PRODUCTS,d);
const eat=(s,d=date,ids)=>{const m=next(s,d).meal;return recordGuidance(s,PRODUCTS,m,'calm',ids||m.pids,new Date(d+'T12:00:00'));};

test('a new parent gets the book sequence, not an alphabetical catalogue; daily food changes without waiting',()=>{
  const s=ready(), before=structuredClone(s);
  assert.equal(next(s).meal.recipeId,'pip-broccoli');assert.deepEqual(s,before);
  eat(s);assert.equal(next(s).status,'recorded');assert.equal(next(s,shiftDate(date,1)).meal.recipeId,'pip-mango');
});
test('refusal and exploration do not introduce food and tomorrow repeats the missed first step',()=>{
  for(const reaction of ['refused','explored']){
    const s=ready(),m=next(s).meal;recordGuidance(s,PRODUCTS,m,reaction,m.pids,now);
    assert.equal(guideProgress(s,PRODUCTS,date).known.length,0);
    assert.equal(next(s,shiftDate(date,1)).meal.recipeId,'pip-broccoli');
  }
});
test('partial eating does not introduce the uneaten egg, and duplicate result submission is rejected',()=>{
  const s=ready();log(s,['p0','p52','p1','p86','p130','p48'],shiftDate(date,-1));
  const m=next(s).meal;assert.equal(m.recipeId,'pip-cauliflower-egg');
  const l=recordGuidance(s,PRODUCTS,m,'calm',['p1'],now);
  assert.deepEqual(l.pids,['p1']);assert.ok(l.offeredPids.includes('p124'));
  assert.equal(recordGuidance(s,PRODUCTS,m,'calm',['p124'],now),null);
  assert.equal(next(s,shiftDate(date,1)).meal.recipeId,'pip-cauliflower-egg');
  assert.equal(allergenRepeats(s,PRODUCTS,date).length,0);
});
test('the full route progresses through three weeks and actual repeat meals, without a loop',()=>{
  const s=ready();let completed=false;
  for(let i=0;i<32;i++){
    const d=shiftDate(date,i),n=next(s,d);
    if(n.status==='complete'){completed=true;break;}
    assert.equal(n.status,'meal');assert.ok(newAllergenKeys(s,PRODUCTS,n.meal.pids,d).length<=1);
    assert.ok(eat(s,d));
  }
  assert.ok(completed);assert.equal(guideProgress(s,PRODUCTS,shiftDate(date,32)).completed,21);
});
test('planned, future, refused and explored meals do not reset the allergen repeat clock',()=>{
  const s=ready();log(s,['p124'],shiftDate(date,-4));log(s,['p124'],date,'refused');log(s,['p125'],date,'explored');log(s,['p124'],shiftDate(date,1));
  const repeat=allergenRepeats(s,PRODUCTS,date)[0];assert.equal(repeat.days,4);assert.equal(repeat.count,1);assert.equal(repeat.due,true);
  assert.equal(daysSince(s,'p124',now),4);assert.equal(nextGuidance(s,PRODUCTS,date,{preview:true}).meal.kind,'repeat');
});
test('repeat counts unique days across foods in a group; unknown dates are not overdue',()=>{
  const s=ready();log(s,['p124'],null);assert.equal(allergenRepeats(s,PRODUCTS,date)[0].due,false);
  log(s,['p124'],shiftDate(date,-4));log(s,['p125'],shiftDate(date,-4));
  assert.equal(allergenRepeats(s,PRODUCTS,date)[0].count,1);
  log(s,['p124'],shiftDate(date,-3));assert.equal(allergenRepeats(s,PRODUCTS,date)[0].due,false);
});
test('reaction and exclusions block automated re-exposure and replacement choices',()=>{
  const s=ready();log(s,['p124'],shiftDate(date,-4),'calm',['rash']);s.settings.excluded=['peanut'];
  assert.equal(allergenRepeats(s,PRODUCTS,date).length,0);
  for(const r of guideAlternatives(s,PRODUCTS,date))assert.ok(!r.pids.includes('p124')&&!r.pids.includes('p160'));
  for(const m of guideForecast(s,PRODUCTS,date,21))assert.ok(!m.pids.includes('p124')&&!m.pids.includes('p160'));
});
test('one nut does not mark every tree nut as introduced',()=>{
  const nuts=PRODUCTS.filter(p=>p.alg==='treenut');assert.ok(nuts.length>1);
  const s=ready();log(s,[nuts[0].id]);assert.equal(newAllergenKeys(s,PRODUCTS,[nuts[1].id],date).length,1);
});
test('missed days create no diary entries or backlog, and future start, readiness and pause are respected',()=>{
  const s=ready();assert.equal(next(s,shiftDate(date,6)).meal.step,1);assert.equal(s.logs.length,0);
  s.guidance.paused=true;assert.equal(next(s).status,'paused');s.guidance.paused=false;
  s.guidance.startDate=shiftDate(date,1);assert.equal(next(s).status,'scheduled');s.guidance.startDate=date;
  s.settings.ready=false;assert.equal(next(s).status,'readiness');
});
test('skipping a day, deferring an introduction, and replacing a meal preserve existing diary and plans',()=>{
  const s=ready();s.guidance.skipDate=date;assert.equal(next(s).status,'recorded');assert.equal(next(s,shiftDate(date,1)).meal.step,1);
  s.guidance.skipDate='';s.guidance.deferred[1]=shiftDate(date,2);assert.equal(next(s).meal.step,2);
  s.guidance.choices[date]='pip-banana';const before=structuredClone(s);assert.equal(next(s).meal.recipeId,'pip-banana');assert.deepEqual(s,before);
});
test('explicit manual plan is respected and completed, while old journey dates stay intact',()=>{
  const s=ready();s.plans=[{id:'manual',pids:['p1'],date,time:'',title:'Мой обед',status:'planned',logId:''}];
  assert.equal(next(s).meal.planId,'manual');eat(s);assert.equal(s.plans[0].status,'done');assert.equal(s.logs[0].planId,'manual');
});
test('forecast and shopping are pure, reflect replacement, and include manual plans',()=>{
  const s=ready();s.guidance.choices[date]='pip-banana';s.plans=[{id:'manual',pids:['p12'],date:shiftDate(date,2),time:'',title:'Кабачок',status:'planned',logId:''}];
  const before=structuredClone(s),forecast=guideForecast(s,PRODUCTS,date),shopping=guideShopping(s,PRODUCTS,date);
  assert.equal(forecast[0].recipeId,'pip-banana');assert.ok(shopping.some(x=>x.name.includes('Банан')));assert.ok(shopping.some(x=>x.name==='Кабачок'));assert.deepEqual(s,before);
});
test('backup migration retains guidance, partial result metadata, shopping and manual edits; deleting a log reopens progress',()=>{
  let s=ready();eat(s);s.guidance.shopping['pip-broccoli']='bought';s.guidance.choices[shiftDate(date,1)]='pip-banana';
  const copy=migrate(JSON.parse(JSON.stringify(s)));assert.ok(validBackup(copy));assert.deepEqual(copy.guidance,s.guidance);assert.deepEqual(copy.logs,s.logs);
  s=removeLog(s,s.logs[0].id);assert.equal(next(s).meal.step,1);
  for(const g of [{...s.guidance,startDate:'bad'},{...s.guidance,choices:{[date]:'missing'}},{...s.guidance,deferred:{99:date}}])assert.equal(validBackup({...s,guidance:g}),false);
});
test('an undated import is known but not a new discovery this week; later refusal does not erase progress',()=>{
  const s=ready();log(s,['p0'],null);log(s,['p0'],date,'refused');
  const p=guideProgress(s,PRODUCTS,date);assert.equal(p.known.length,1);assert.equal(p.newThisWeek,0);assert.equal(next(s,shiftDate(date,1)).meal.step,2);
});

test('a repeat entered directly in the diary advances the route without needing a journey button',()=>{
  const s=ready();log(s,['p0','p52','p1','p86','p130'],shiftDate(date,-2));
  assert.equal(next(s).meal.step,6);log(s,['p52'],date);
  assert.equal(next(s).status,'recorded');assert.equal(next(s,shiftDate(date,1)).meal.step,7);
});
test('replacing an explicit meal updates that plan, and removing it is reversible',()=>{
  const s=ready();s.plans=[{id:'manual',pids:['p52'],recipeId:'pip-mango',date,time:'',title:'Манго',status:'planned',logId:''}];
  const ui=createGuidanceUI({getState:()=>s,products:()=>PRODUCTS,btn:()=>'',modal:()=>{},save:()=>true,close:()=>{},toast:()=>{},fmt:x=>x,nutritionBadges:()=>'',planCard:()=>''});
  ui.actions['guide-change'](date+':manual');ui.actions['guide-choose']('pip-banana');
  assert.equal(s.plans[0].recipeId,'pip-banana');assert.deepEqual(s.plans[0].pids,['p50']);assert.equal(s.guidance.choices[date],undefined);
  ui.actions['guide-remove-plan']('manual');assert.equal(s.plans[0].status,'skipped');assert.equal(s.logs.length,0);
  ui.actions['guide-restore-plan']('manual');assert.equal(s.plans[0].status,'planned');assert.ok(validBackup(s));
});

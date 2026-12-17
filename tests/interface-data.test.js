import test from 'node:test';
import assert from 'node:assert/strict';
import { blank,migrate,validBackup } from '../js/core.js';
import { PRODUCTS } from '../js/data.js';
import { newFoodIds,repeatGroups,repeatPlan } from '../js/interface-data.js';
import { PROFILE_PHOTO_LIMIT,validProfilePhoto,applyTheme } from '../js/preferences.js';
const date='2026-12-17';
const add=(s,pids,day=date,reaction='calm',symptoms=[])=>s.logs.push({id:'l'+s.logs.length,pids,date:day,time:'12:00',reaction,symptoms,note:''});
test('new food list uses first actual eaten date, never an unknown first date or a future/refused offer',()=>{
  const s=blank();add(s,['p0'],'2026-12-11');add(s,['p1'],'2026-12-10');add(s,['p1']);add(s,['p2'],null);add(s,['p2']);add(s,['p3'],'2026-12-18');add(s,['p4'],date,'refused');add(s,['p5'],date,'explored');
  assert.deepEqual(newFoodIds(s,date),['p0']);
});
test('repeat groups count days once, keep only actually tried products, and do not count plans',()=>{
  const s=blank();add(s,['p124'],'2026-12-11');add(s,['p124'],'2026-12-11');add(s,['p125']);add(s,['p124'],'2026-12-18');
  s.plans.push({id:'plan',date,status:'planned',pids:['p160']});
  const groups=repeatGroups(s,PRODUCTS,date);assert.equal(groups.length,1);assert.equal(groups[0].count,2);assert.deepEqual(groups[0].foods.map(p=>p.id),['p124','p125']);
});
test('one tried nut does not introduce other nuts; existing repeats are located across available known products',()=>{
  const s=blank(),nut=PRODUCTS.find(p=>p.alg==='treenut');add(s,[nut.id]);
  const g=repeatGroups(s,PRODUCTS,date)[0];assert.equal(g.foods.length,1);
  s.plans.push({id:'later',date:'2026-12-20',status:'planned',pids:[nut.id]},{id:'earlier',date,status:'planned',pids:[nut.id]});
  assert.equal(repeatPlan(s,PRODUCTS,g.key,date).id,'earlier');
});
test('observed and excluded allergens remain in history but cannot generate a repeat',()=>{
  const s=blank();add(s,['p124'],date,'calm',['rash']);add(s,['p160']);s.settings.excluded=['peanut'];
  const groups=repeatGroups(s,PRODUCTS,date);assert.equal(groups.length,2);assert.ok(groups.every(g=>g.available.length===0));
  s.plans.push({id:'unsafe',date,status:'planned',pids:['p124','p160']});assert.equal(repeatPlan(s,PRODUCTS,'egg',date),null);
});
test('profile photo and theme round trip in backup while old backups stay compatible',()=>{
  const s=blank();s.child.photo='data:image/jpeg;base64,/9j/2Q==';s.settings.theme='tiffany';
  assert.ok(validBackup(s));const restored=migrate(JSON.parse(JSON.stringify(s)));assert.equal(restored.child.photo,s.child.photo);assert.equal(restored.settings.theme,'tiffany');
  delete s.child.photo;assert.ok(validBackup(s));assert.equal(migrate(s).child.photo,'');
  for(const photo of ['https://example.org/private-photo.jpg','data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,'+'a'.repeat(PROFILE_PHOTO_LIMIT)]){s.child.photo=photo;assert.equal(validBackup(s),false);assert.equal(migrate(s).child.photo,'');}
});
test('all four themes apply to the document, including safe fallback for older unknown values',()=>{
  for(const [key,accent] of [['berry','#aa3454'],['forest','#306c52'],['violet','#43364f'],['tiffany','#126b68'],['unknown','#aa3454']]){
    const styles=new Map(),doc={documentElement:{dataset:{},style:{setProperty:(k,v)=>styles.set(k,v)}}};applyTheme(key,doc);assert.equal(styles.get('--accent'),accent);assert.equal(styles.get('--berry'),accent);
  }
  assert.equal(validProfilePhoto('data:image/jpeg;base64,<script>'),false);
});

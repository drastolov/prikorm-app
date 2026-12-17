import { tasted, allergens, blocked, today } from './core.js';
import { shiftDate, validDay } from './planner.js';

export function newFoodIds(state,date=today()) {
  const firsts=new Map();
  for(const log of state.logs.filter(l=>tasted(l)&&(!l.date||l.date<=date))) for(const id of log.pids) {
    const value=log.date&&validDay(log.date)?log.date:'';
    if(!firsts.has(id)||value<firsts.get(id))firsts.set(id,value);
  }
  return [...firsts].filter(([,d])=>d&&d>shiftDate(date,-7)).map(([id])=>id);
}
export function repeatGroups(state,products,date=today()) {
  const logs=state.logs.filter(l=>tasted(l)&&(!l.date||l.date<=date));
  const groups=new Map();
  for(const p of products) {
    const history=logs.filter(l=>l.pids.includes(p.id));
    if(!history.length)continue;
    for(const key of allergens(p)) {
      const item=groups.get(key)||{key,foods:[],available:[],dates:new Set(),logs:[]};
      item.foods.push(p);
      if(!blocked(state,p,products))item.available.push(p);
      for(const l of history){if(l.date&&validDay(l.date))item.dates.add(l.date);if(!item.logs.some(x=>x.id===l.id))item.logs.push(l);}
      groups.set(key,item);
    }
  }
  return [...groups.values()].map(g=>{const dates=[...g.dates].sort();return {...g,dates,last:dates.at(-1)||'',count:dates.filter(d=>d>shiftDate(date,-7)).length};});
}
export function repeatPlan(state,products,key,date=today()) {
  const group=repeatGroups(state,products,date).find(g=>g.key===key);
  const allowed=new Set(group?.available.map(p=>p.id)||[]);
  return state.plans.filter(p=>p.status==='planned'&&p.date>=date&&p.pids.some(id=>allowed.has(id))).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''))[0]||null;
}

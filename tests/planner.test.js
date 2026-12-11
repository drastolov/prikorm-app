import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, migrate, validBackup, removeLog, status } from '../js/core.js';
import { completePlan, planCalendar, shiftDate, validPlans } from '../js/planner.js';
const plan = () => ({ id:'test-1', title:'Завтрак', date:'2026-12-11', time:'09:00', pids:['p0'], status:'planned', logId:'' });
const now = new Date('2026-12-11T08:00:00');
test('old backups remain valid; new plans survive serialization and migration', () => {
  const s = blank(); delete s.plans;
  assert.ok(validBackup(s)); assert.deepEqual(migrate(s).plans, []);
  s.plans = [plan()]; assert.ok(validBackup(s));
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))).plans, s.plans);
});
test('planner rejects impossible dates, invalid times, duplicate IDs and calendar injection IDs', () => {
  for (const patch of [{id:'bad\r\nBEGIN:VEVENT'}, {date:'2026-02-31'}, {time:'25:00'}, {pids:[]}, {status:'unknown'}]) {
    const s = blank(); s.plans = [{...plan(), ...patch}]; assert.equal(validBackup(s), false);
  }
  assert.equal(validPlans([plan(),plan()]), false);
});
test('completion creates one linked diary entry and cannot be repeated', () => {
  const s = blank(); s.plans = [plan()];
  const row = completePlan(s,'test-1','calm',now);
  assert.equal(s.plans[0].logId, row.id); assert.equal(s.plans[0].status,'done');
  assert.equal(row.observationChecked,false);
  assert.equal(completePlan(s,'test-1','calm',now), null);
  assert.equal(s.logs.length,1);
  assert.equal(status(s,'p0'),'tried');
});
test('future or skipped plan cannot be recorded; refusal is not eaten', () => {
  const s=blank(); s.plans=[{...plan(),date:'2026-12-12'}];
  assert.equal(completePlan(s,'test-1','calm',now),null);
  s.plans[0]= {...plan(),status:'skipped'};
  assert.equal(completePlan(s,'test-1','calm',now),null);
  s.plans[0]=plan(); completePlan(s,'test-1','refused',now);
  assert.equal(status(s,'p0'),'learning');
});
test('deleting linked diary entry reopens its plan without removing unrelated records', () => {
  let s=blank(); s.plans=[plan()]; const row=completePlan(s,'test-1','calm',now);
  s=removeLog(s,row.id); assert.equal(s.logs.length,0); assert.equal(s.plans[0].status,'planned');
  assert.equal(s.plans[0].logId,'');
});
test('calendar includes only timed upcoming pending plans and escapes text', () => {
  const p={...plan(),title:'Обед, суп;\nBEGIN:VEVENT'};
  const file=planCalendar([p,{...plan(),id:'old',date:'2026-12-10'}, {...plan(),id:'done',status:'done'}, {...plan(),id:'untimed',time:''}],now);
  assert.equal(file.split('\r\nBEGIN:VEVENT\r\n').length,2);
  assert.ok(file.includes('SUMMARY:Обед\\, суп\\;\\nBEGIN:VEVENT'));
  assert.ok(file.includes('DTSTART:20261211T090000'));
  assert.ok(file.includes('BEGIN:VALARM'));
  assert.equal(planCalendar([],now),'');
  assert.ok(planCalendar([p],now).includes('UID:plan-test-1@prikorm'));
});
test('week navigation crosses month and year boundaries', () => {
  assert.equal(shiftDate('2026-12-31',1),'2027-01-01');
  assert.equal(shiftDate('2026-03-01',-1),'2026-02-28');
});

test('calendar folds long UTF-8 titles to RFC-sized lines', () => {
  const file=planCalendar([{...plan(),title:'Очень длинное название завтрака '.repeat(3)}],now);
  assert.ok(file.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
});

test('calendar omits past times today', () => { assert.equal(planCalendar([plan()],new Date('2026-12-11T12:00:00')), ''); });

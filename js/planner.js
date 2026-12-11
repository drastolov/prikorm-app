import { today, uuid } from './core.js';

export const shiftDate = (date, offset) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + offset);
  return today(d);
};
export const validDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(+new Date(`${v}T12:00:00`)) && today(new Date(`${v}T12:00:00`)) === v;
export const validTime = (v) => v === '' || (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
export function validPlans(plans) {
  return Array.isArray(plans) && plans.length <= 5000 &&
    new Set(plans.map(p => p?.id)).size === plans.length && plans.every(p => p &&
      typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 100 && /^[a-zA-Z0-9_-]+$/.test(p.id) && validDay(p.date) && validTime(p.time) &&
      typeof p.title === 'string' && p.title.length > 0 && p.title.length <= 100 &&
      Array.isArray(p.pids) && p.pids.length > 0 && p.pids.length <= 100 && p.pids.every(id => typeof id === 'string' && id.length <= 100) &&
      ['planned', 'skipped', 'done'].includes(p.status) && (p.journeyId === undefined || (typeof p.journeyId === 'string' && /^[\w-]{1,100}$/.test(p.journeyId) && Number.isInteger(p.day) && p.day >= 1 && p.day <= 21 && (p.extra === undefined || typeof p.extra === 'boolean') && typeof p.recipeId === 'string' && p.recipeId.length <= 100)) && typeof (p.logId ?? '') === 'string' && (p.logId || '').length <= 100);
}
export function completePlan(state, id, reaction, now = new Date()) {
  const plan = state.plans.find(p => p.id === id);
  if (!plan || plan.status !== 'planned' || plan.date > today(now) || !['calm', 'loved', 'refused', 'explored'].includes(reaction)) return null;
  if (plan.journeyId && (state.journey?.paused || state.plans.some(p => p.journeyId === plan.journeyId && p.status === 'planned' && (p.day < plan.day || (p.day === plan.day && !p.extra && plan.extra))))) return null;
  const log = { id: uuid(), pids: [...plan.pids], date: plan.date,
    time: plan.time || (plan.date === today(now) ? now.toTimeString().slice(0, 5) : ''),
    reaction, symptoms: [], note: '', observationChecked: false, planId: plan.id };
  state.logs.push(log);
  plan.status = 'done';
  plan.logId = log.id;
  return log;
}
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
export function planCalendar(plans, now = new Date()) {
  const events = plans.filter(p => p.status === 'planned' && p.time && (p.date > today(now) || (p.date === today(now) && p.time >= now.toTimeString().slice(0,5))));
  if (!events.length) return '';
  const stamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  // Floating local times follow the calendar's timezone. Stable IDs avoid new IDs on re-export.
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prikorm//Planner//RU', 'CALSCALE:GREGORIAN'];
  for (const p of events) lines.push('BEGIN:VEVENT', `UID:plan-${p.id}@prikorm`, `DTSTAMP:${stamp}`,
    `DTSTART:${p.date.replaceAll('-', '')}T${p.time.replace(':', '')}00`, 'DURATION:PT15M',
    `SUMMARY:${icsText(p.title)}`, 'DESCRIPTION:Ваш план прикорма. Можно изменить или пропустить.',
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:План прикорма', 'END:VALARM', 'END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

function foldLine(line) {
  const encoder = new TextEncoder();
  let result = '', width = 0;
  for (const char of line) {
    const n = encoder.encode(char).length;
    if (width + n > 75) { result += '\r\n '; width = 1; }
    result += char; width += n;
  }
  return result;
}

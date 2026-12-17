import { ALG } from './data.js';
import { escape as e, today, ageMonths, blocked } from './core.js';
import { starterRecipe, recipeNutrition } from './journey.js';
import { shiftDate, validDay } from './planner.js';
import { GUIDE_STEPS, beginGuidance, guideSettings, nextGuidance, guideProgress, guideAlternatives, recordGuidance, guideForecast, guideShopping, newAllergenKeys, isUserPlan } from './guidance.js';

export function createGuidanceUI(ctx) {
  const {getState, products, btn, modal, save, close, toast, fmt, nutritionBadges} = ctx;
  let resultMeal=null, changeDate=today(), changePlanId='';
  const settings=()=>{const s=getState(); if(!s.guidance)s.guidance={...guideSettings(s)};return s.guidance;};
  const name=id=>products().find(p=>p.id===id)?.name || 'Продукт';
  const plural=(n,one,few,many)=>n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many;
  const pip=`<img src="assets/pip-v1.webp" width="56" height="56" alt="Пип">`;
  function progressCard() {
    const p=guideProgress(getState(),products());
    return `<section class="guide-progress" aria-label="Прогресс прикорма"><button data-action="known-foods"><strong>${p.known.length}</strong><span>${plural(p.known.length,'продукт попробовали','продукта попробовали','продуктов попробовали')}</span></button><button data-action="progress"><strong>+${p.newThisWeek}</strong><span>${plural(p.newThisWeek,'новый','новых','новых')} за 7 дней</span></button><button data-action="guide-allergens"><strong>${p.repeats.length}</strong><span>${plural(p.repeats.length,'знакомый аллерген','знакомых аллергена','знакомых аллергенов')}</span></button></section>`;
  }
  function card() {
    const s=getState(), n=nextGuidance(s,products()), g=guideSettings(s);
    let title='', text='', action='';
    if(n.status==='start') {
      title='Начнём с одного знакомства';
      text='Пип предложит еду на сегодня, учтёт съеденное и напомнит о повторах. Мягкие кусочки и самостоятельная еда.';
      action=btn('Подобрать первый шаг','guide-start')+btn('Уже начали? Отметить знакомые продукты','import-foods','','text-button');
    } else if(n.status==='readiness') {
      title='Сначала — готовность малыша'; text='Укажите дату рождения и признаки готовности в профиле. Маршрут рассчитан на начало прикорма примерно с 6 месяцев.';
      action=btn('Настроить профиль','profile')+btn('Как понять, что пора','article','start','text-button');
    } else if(n.status==='paused') {
      title='Пока побудем на паузе';text='Дневник сохранён. Продолжим с учётом того, что малыш уже попробовал.';action=btn('Продолжить','guide-start');
    } else if(n.status==='scheduled') {
      title='Начинаем '+fmt(n.date);text='До старта можно посмотреть маршрут и отметить знакомые продукты.';action=btn('Посмотреть маршрут','guide-plan');
    } else if(n.status==='recorded') {
      const tomorrow=nextGuidance(s,products(),shiftDate(today(),1));
      title=g.skipDate===today()?'Сегодня без спешки':'Сегодня записали ✓';
      text=tomorrow.meal?`Следующая идея — ${tomorrow.meal.title.toLowerCase()}. Завтра сверим её с дневником.`:'Пип учтёт сегодняшний результат при следующем знакомстве.';
      action=btn('Записать ещё приём пищи','add-log','','button secondary')+btn('Посмотреть следующий шаг','guide-plan','','text-button');
    } else if(n.status==='complete') {
      title='Первые три недели освоены';text='Продолжаем повторять знакомые продукты. Следующие недели ещё готовятся; свои блюда можно добавлять в план.';
      action=btn('Спланировать своё блюдо','plan-add','','button secondary');
    } else if(n.status==='restricted') {
      title='Подберём другой вариант';text='Оставшиеся шаги отложены или содержат продукты с отмеченными ограничениями. Их не предлагаем автоматически.';
      action=btn('Выбрать замену','guide-change')+btn('Посмотреть маршрут','guide-plan','','text-button');
    }
    if(n.status!=='meal')return `<section class="guide-next dash-panel"><span class="eyebrow">ВАШ СЛЕДУЮЩИЙ ШАГ</span><h2>${e(title)}</h2><p>${e(text)}</p><div class="guide-main-actions">${action}</div><div class="guide-pip">${pip}<p>Ложка наготове. Спешка — за дверью.</p></div></section>`;
    const m=n.meal,r=starterRecipe(m.recipeId), known=new Set(n.progress.known.map(p=>p.id));
    const fresh=newAllergenKeys(s,products(),m.pids);
    return `<section class="guide-next dash-panel" aria-label="Еда на сегодня"><div class="panel-heading"><span class="eyebrow">${m.kind==='repeat'?'СЕГОДНЯ · ПОВТОР АЛЛЕРГЕНА':'СЕГОДНЯ · ОДИН СЛЕДУЮЩИЙ ШАГ'}</span>${m.step?`<span class="guide-week">Неделя ${m.week}</span>`:''}</div>
      <div class="guide-meal-title"><span aria-hidden="true">${e(m.emoji || '🥣')}</span><h2>${e(m.title)}</h2></div>
      <p class="guide-reason">${e(m.reason)}</p><div class="guide-foods">${m.pids.map(id=>`<button class="food-chip" data-action="product" data-id="${e(id)}">${e(name(id))}<small>${known.has(id)?'уже пробовали':'новое'}</small></button>`).join('')}</div>
      ${r?nutritionBadges(recipeNutrition(r,m.pids)):''}
      ${fresh.length?`<p class="guide-allergen-note">${fresh.length>1?'В блюде несколько новых аллергенов. Замените его: знакомим с одним новым распространённым аллергеном за приём пищи.':'Первое знакомство с аллергеном. Предложите небольшую пробу в первой половине дня и наблюдайте; другой новый аллерген в этот приём не добавляйте.'}</p>`:''}
      ${m.restricted?'<p class="notice warning">В вашем плане есть продукт с ограничением. Замените блюдо; фактические наблюдения можно сохранить в дневнике.</p>':''}
      <div class="guide-main-actions">${btn(r?'Как приготовить и подать':'Посмотреть подачу',r?'guide-recipe':'product',r?m.recipeId:m.pids[0],'button secondary')}${btn('Отметить, как поели','guide-result')}</div>
      <div class="guide-edit-actions">${btn('Заменить','guide-change','','text-button')}${btn('Сегодня пропустим','guide-skip','','text-button')}</div>
      <div class="guide-pip">${pip}<p>${e(m.hint)}</p></div></section>`;
  }
  function repeatStrip() {
    const repeats=guideProgress(getState(),products()).repeats;
    if(!repeats.length)return '';
    const due=repeats.filter(x=>x.due), unknown=repeats.some(x=>x.days===null);
    return `<button class="guide-repeat-strip" data-action="guide-allergens"><span aria-hidden="true">↻</span><span><b>${due.length?'Вспомним: '+due.map(x=>x.foods[0].name).join(', '):'Повторы аллергенов под контролем'}</b><small>${due.length?'Пип учитывает их в следующем предложении':unknown?'У части проб нет даты — можно уточнить в дневнике':'Считаем съеденные пробы, а не планы'}</small></span><span aria-hidden="true">›</span></button>`;
  }
  function result() {
    const n=nextGuidance(getState(),products());if(n.status!=='meal')return;
    resultMeal=n.meal;
    modal('Как поели?',`<h2>${e(resultMeal.title)}</h2><form id="guide-result-form"><fieldset><legend>${resultMeal.pids.length>1?'Что ребёнок действительно съел?':'Удалось попробовать?'}</legend><p class="small muted">${resultMeal.pids.length>1?'Снимите отметки с того, что осталось на тарелке.':'Даже небольшая съеденная проба — запись в дневнике.'}</p><div class="guide-eaten">${resultMeal.pids.map(id=>`<label class="check"><input type="checkbox" name="eaten" value="${e(id)}" checked>${e(name(id))}</label>`).join('')}</div></fieldset><button class="button guide-full">${resultMeal.pids.length>1?'Попробовал отмеченное':'Попробовал'}</button></form><div class="guide-edit-actions">${btn('Только потрогал','guide-no-eat','explored','button ghost')}${btn('Не захотел','guide-no-eat','refused','button ghost')}</div>${btn('Есть симптомы или хочу добавить детали','guide-detail','','text-button')}<p class="small muted">Отметка о пробе не подтверждает переносимость. Наблюдения можно добавить и позже.</p>`);
  }
  function finish(reaction,pids) {
    if(!resultMeal)return;
    const log=recordGuidance(getState(),products(),resultMeal,reaction,pids);
    if(!log)return toast('Предложение изменилось. Откройте результат заново.');
    if(save()){close();toast(reaction==='calm'?'Сохранили съеденное. Следующий шаг учтён.':'Сохранили знакомство. Пробу не засчитываем — вернёмся к ней позже.');}
  }
  function change(value) {
    const [date,planId='']=String(value || '').split(':');
    changeDate=validDay(date)?date:today();
    changePlanId=planId || nextGuidance(getState(),products(),changeDate).meal?.planId || '';
    const list=guideAlternatives(getState(),products(),changeDate);
    modal('Заменить блюдо',`<h2>Что удобнее приготовить?</h2><p class="muted">${fmt(changeDate)}. Сначала знакомые продукты, затем новые идеи. Покупки обновятся.</p><div class="guide-choices">${list.map(r=>`<button data-action="guide-choose" data-id="${e(r.id)}"><span>${r.emoji}</span><div><b>${e(r.name)}</b><small>${e(r.timing)}</small></div><span>→</span></button>`).join('')||'<p>Подходящих рецептов пока нет. Можно составить свой план с учётом рекомендаций специалиста.</p>'}</div>${btn('Выбрать свои продукты','plan-add','','text-button')}`);
  }
  function plan() {
    const s=getState(), g=guideSettings(s), p=guideProgress(s,products()), forecast=guideForecast(s,products());
    const manual=s.plans.filter(isUserPlan).filter(x=>x.status==='planned').sort((a,b)=>a.date.localeCompare(b.date));
    modal('Ваш маршрут',`<h2>План в вашем темпе</h2><p class="muted">Порядок знакомств сохраняется, даты подстраиваются под дневник. Это идеи для знакомства, а не всё питание за день.</p><h3>Ближайшие дни</h3><p class="small muted">Предварительно: если ребёнок попробует предложенное. После отказа или замены пересчитаем.</p><div class="guide-plan-list">${forecast.map(m=>`<article><div><small>${m.date===today()?'Сегодня':fmt(m.date)} · ${m.kind==='repeat'?'повтор аллергена':m.step?'шаг '+m.step:'ваш план'}</small><b>${e(m.title)}</b></div>${m.recipeId?btn('Рецепт','guide-recipe',m.recipeId,'text-button'):btn('Подача','product',m.pids[0],'text-button')}${btn('Заменить','guide-change',m.date+':'+(m.planId||''),'text-button')}</article>`).join('')||'<p>После следующей записи обновим предложения. Можно добавить свой план.</p>'}</div>
      <details class="guide-details"><summary>Все знакомства · ${p.completed} из ${GUIDE_STEPS.length} шага</summary>${[1,2,3].map(w=>`<h3>Неделя ${w}</h3><div class="guide-plan-list">${p.steps.filter(x=>x.week===w).map(x=>`<article><span class="guide-step-mark ${x.done?'done':''}">${x.done?'✓':x.day}</span><div><b>${e(starterRecipe(x.recipeId).name)}</b><small>${x.done?'Есть в истории':x.restricted?'Есть ограничение':x.deferred?'Отложили до '+fmt(shiftDate(g.deferred[x.day],1)):'Предстоит'}</small></div>${!x.done&&!x.restricted?btn(x.deferred?'Вернуть':'Отложить','guide-defer',String(x.day),'text-button'):''}</article>`).join('')}</div>`).join('')}</details>
      ${manual.length?`<details class="guide-details"><summary>Ваши отдельные планы · ${manual.length}</summary>${manual.map(ctx.planCard).join('')}</details>`:''}
      ${s.plans.some(x=>x.status==='skipped'&&isUserPlan(x))?`<details class="guide-details"><summary>Убрано из плана</summary>${s.plans.filter(x=>x.status==='skipped'&&isUserPlan(x)).map(x=>`<div class="plan-item"><b>${e(x.title)} · ${fmt(x.date)}</b>${btn('Вернуть','guide-restore-plan',x.id,'text-button')}</div>`).join('')}</details>`:''}
      ${s.plans.some(x=>x.journeyId)?`<details class="guide-details"><summary>Ранее сохранённый календарь</summary><p class="small muted">Сохранили ваши даты и блюда. Новый маршрут ориентируется на дневник; старые дни не нужно закрывать по порядку.</p>${s.plans.filter(x=>x.journeyId).map(ctx.planCard).join('')}</details>`:''}
      <div class="form-actions">${btn('＋ Свой приём пищи','plan-add','','button secondary')}${btn('Покупки на 7 дней','guide-shopping','','button secondary')}${btn(g.paused?'Продолжить маршрут':'Поставить на паузу',g.paused?'guide-start':'guide-pause','','text-button')}</div>`);
  }
  function allergenPanel() {
    const list=guideProgress(getState(),products()).repeats;
    modal('Повторы аллергенов',`<h2>Знакомимся — и не забываем</h2><p class="muted">В маршруте ориентируемся на две съеденные пробы в разные дни за 7 дней. Это подсказка для планирования, не жёсткий срок.</p><div class="guide-plan-list">${list.map(x=>`<article><span>${e(ALG[x.group]?.e || '↻')}</span><div><b>${e(x.key.includes(':')?x.foods[0].name:ALG[x.group]?.n || x.group)}</b><small>${x.last?'Последняя проба '+fmt(x.last):'Дата прежней пробы неизвестна'}</small><span>${x.count} ${plural(x.count,'день','дня','дней')} за последние 7 дней${x.due?' · можно повторить':''}</span></div>${btn('История','product',x.foods[0].id,'text-button')}</article>`).join('')||'<p>Здесь появятся аллергены, которые ребёнок действительно съел. Отказ и знакомство руками сюда не входят.</p>'}</div><p class="small muted">При отмеченной реакции продукт и связанная группа исключаются из автоматических идей. Повторную пробу обсудите с врачом. Отметка группы не означает переносимость каждого продукта.</p><details class="guide-details"><summary>Как работают подсказки</summary><p>Предлагаем вспомнить аллерген, если прошло 3 дня с последней съеденной пробы и за последние 7 дней отмечено меньше двух дней с ним. Неизвестная дата не считается просрочкой. Новые распространённые аллергены вводим по одному за приём.</p><p>При тяжёлой экземе или установленной пищевой аллергии согласуйте введение с врачом.</p><a class="source" href="https://allergy.org.au/hp/prevention/infant-feeding-guidelines/" target="_blank" rel="noopener">Рекомендации ASCIA ↗</a><p class="small muted">ASCIA рекомендует продолжать переносимые аллергены как минимум еженедельно. Два дня в нашем маршруте — выбранный ритм планирования.</p></details>`);
  }
  function shopping() {
    const list=guideShopping(getState(),products());
    modal('Покупки',`<h2>На ближайшие 7 дней</h2><p class="muted">По текущим предложениям и вашим отдельным планам. После записи или замены список обновится. Количество — на приготовление, не порция малыша.</p><div class="shopping-list">${list.map(i=>`<label class="guide-shopping-row ${i.status?'checked':''}"><input type="checkbox" data-guide-buy="${i.id}" ${i.status?'checked':''}><span><b>${e(i.name)}</b><small>${e(i.amount)}</small></span></label>`).join('')||'<p>Начните маршрут или добавьте будущий приём пищи.</p>'}</div>${btn('Скопировать список','guide-copy','','button secondary')}`);
  }
  const actions={
    'guide-home':()=>{close();ctx.home?.();},
    'guide-start':()=>{beginGuidance(getState());if(save())close();},
    'guide-result':result,'guide-change':change,'guide-plan':plan,'guide-allergens':allergenPanel,'guide-shopping':shopping,
    'guide-recipe':id=>ctx.recipe(id+':guide'),
    'guide-no-eat':reaction=>finish(reaction,resultMeal?.pids),
    'guide-detail':()=>{if(resultMeal)ctx.logDetail(resultMeal);},
    'guide-choose':id=>{if(!guideAlternatives(getState(),products(),changeDate).some(r=>r.id===id))return;
      const p=getState().plans.find(p=>p.id===changePlanId && p.status==='planned'),r=starterRecipe(id);
      if(changePlanId&&!p)return toast('Этот план уже изменился. Откройте замену заново.');
      if(p){p.recipeId=r.id;p.title=r.name;p.pids=[...r.pids];p.userEdited=true;}else settings().choices[changeDate]=id;
      if(save()){close();toast('Заменили. Покупки и следующий шаг обновлены.');}},
    'guide-remove-plan':id=>{const p=getState().plans.find(p=>p.id===id&&p.status==='planned');if(p){p.status='skipped';if(save()){plan();toast('Убрали. Можно вернуть в разделе «Убрано из плана».');}}},
    'guide-restore-plan':id=>{const p=getState().plans.find(p=>p.id===id&&p.status==='skipped');if(p){p.status='planned';if(save())plan();}},
    'guide-skip':()=>{settings().skipDate=today();if(save())toast('Сегодня без задания. Дневник остаётся под рукой.');},
    'guide-pause':()=>{settings().paused=true;if(save())close();},
    'guide-defer':id=>{if(!GUIDE_STEPS.some(x=>x.day===Number(id)))return;const g=settings();if(g.deferred[id]>=today())delete g.deferred[id];else g.deferred[id]=shiftDate(today(),2);if(save())plan();},
    'guide-copy':async()=>{const text='Покупки на 7 дней\n'+guideShopping(getState(),products()).map(x=>`${x.status?'✓':'○'} ${x.name} — ${x.amount}`).join('\n');try{await navigator.clipboard.writeText(text);toast('Список скопирован');}catch{modal('Список покупок',`<textarea readonly aria-label="Список покупок" rows="12">${e(text)}</textarea>`);}},
  };
  return {card,progressCard,repeatStrip,actions,plan,
    submit:(form,f)=>{if(form.id!=='guide-result-form')return false;const pids=f.getAll('eaten');if(!pids.length){toast('Выберите съеденное или отметьте «Не захотел».');return true;}finish('calm',pids);return true;},
    change:el=>{if(!el.dataset.guideBuy)return false;const g=settings();if(el.checked)g.shopping[el.dataset.guideBuy]='bought';else delete g.shopping[el.dataset.guideBuy];if(save())shopping();return true;},
  };
}

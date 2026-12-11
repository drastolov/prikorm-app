import { today, ageMonths, escape as e, status, reacted, blocked } from './core.js';
import { shiftDate, validTime } from './planner.js';
import { STARTER_RECIPES, WEEK, starterRecipe, starterEligibility, startJourney, journeyPlans, nextJourneyPlan, moveJourney, shoppingList, recipePids, recipeNutrition } from './journey.js';

const pip = (className='') => `<img class="pip-image ${className}" src="assets/pip-v1.webp" width="180" height="180" alt="Пип, мягкий пингвинёнок">`;
export function createJourneyUI(ctx) {
  const { btn, modal, save, close, toast, fmt, products, getState, nutritionBadges } = ctx;
  const state = getState;
  const recipeDrafts = new Map();
  const recipePlan = (id,planId='') => journeyPlans(state()).find(p=>p.recipeId===id && (planId?p.id===planId:p.status==='planned'));
  const selectedPids = (r,planId='') => recipePlan(r.id,planId)?.pids || recipeDrafts.get(r.id) || r.pids;
  const foodWarning = ids => ids.some(id=>{const p=products().find(p=>p.id===id);return !p||blocked(state(),p,products());});
  const restriction = () => starterEligibility(state(), products());
  const planWarning = p => p.pids.some(id => { const food = products().find(p => p.id === id); return !food || blocked(state(),food,products()); });
  const sourceLinks = sources => sources.map(([label,url]) => `<a class="source" href="${e(url)}" target="_blank" rel="noopener">${e(label)} ↗</a>`).join('');
  const jumpHome = date => { close(); ctx.home(date || today()); };
  function card() {
    const s = state();
    if (!s.journey) return `<section class="pip-start dash-panel"><div><span class="eyebrow">ПЕРВАЯ НЕДЕЛЯ С ПИПОМ</span><h2>Маленькие руки.<br>Большие открытия.</h2><p>Первая неделя по книге Solid Starts: рецепты, две формы подачи и готовый список покупок. В вашем темпе.</p><div class="form-actions">${btn('Посмотреть неделю →','journey-preview','','button')}${btn('Я выберу сама','journey-manual','','text-button')}</div><span class="small muted">Для начала прикорма примерно с 6 месяцев</span></div>${pip()}</section>`;
    const ps=journeyPlans(s), next=nextJourneyPlan(s), count=ps.filter(p=>p.status==='done').length;
    if (!next) return `<section class="pip-start dash-panel"><div><span class="eyebrow">НЕДЕЛЯ С ПИПОМ</span><h2>Сохранили ваши открытия</h2><p>${count} ${count===1?'день отмечен':'дней отмечено'} в дневнике. Можно повторить знакомое или составить следующий план.</p><div class="form-actions">${btn('Итоги недели','journey-preview')}${btn('Спланировать дальше','plan-add','','button secondary')}</div></div>${pip()}</section>`;
    const r=starterRecipe(next.recipeId), warning=restriction() || planWarning(next), paused=s.journey.paused;
    const overdue=next.date<today();
    const activeDate=next.date===today()?'Сегодня':overdue?'Продолжим, когда удобно':fmt(next.date);
    const humor=paused?'Пауза — тоже часть плана. Я пока присмотрю за ложкой.':WEEK.find(([id])=>id===next.recipeId)?.[1] || 'План готов. Совещание с холодильником можно закрывать.';
    return `<section class="pip-today dash-panel" aria-label="Первая неделя с Пипом"><div class="panel-heading"><div><span class="eyebrow">НЕДЕЛЯ 1 · ДЕНЬ ${next.day}</span><h2>${activeDate}</h2></div>${btn('Вся неделя →','journey-preview','','text-button')}</div><div class="pip-day-strip" aria-label="Дни маршрута">${ps.map(p=>`<button class="${p.id===next.id?'selected':''} ${p.status==='done'?'done':''}" data-action="journey-day" data-id="${p.id}" aria-label="День ${p.day}, ${e(p.title)}, ${fmt(p.date)}${p.status==='done'?', отмечен':''}"><small>День</small><b>${p.status==='done'?'✓':p.day}</b></button>`).join('')}</div><div class="pip-meal"><div class="pip-meal-art" aria-hidden="true">${r?.emoji || '🥣'}</div><div><h3>${e(next.title)}</h3><div class="badges">${next.pids.map(id=>`<span class="badge ${status(s,id)==='new'?'gray':''}">${e(products().find(p=>p.id===id)?.name || 'Продукт')} · ${status(s,id)==='new'?'знакомимся':status(s,id)==='learning'?'ещё знакомимся':'есть в истории'}</span>`).join('')}</div>${r?nutritionBadges(recipeNutrition(r,next.pids)):''}<p class="small muted">${r?e(r.timing):'Ваш пункт плана'} · ${next.time || 'в удобное время'}</p></div></div>${warning?'<p class="notice warning">Проверьте готовность и отмеченные ограничения в профиле. Дневник и ваш план остаются доступны.</p>':''}${paused?'<p class="notice">Маршрут на паузе. Продолжите, когда будет удобно.</p>':''}<div class="form-actions">${r?btn('Как приготовить','starter-recipe',r.id+':'+next.id,'button secondary'):btn('Посмотреть продукты','journey-day',next.id,'button secondary')}${!paused&&!warning&&next.date===today()?btn('Отметить результат','plan-result',next.id):''}${overdue&&!paused?btn('Продолжить сегодня','journey-resume','','button'):''}${paused?btn('Продолжить маршрут','journey-resume','','button'):''}</div><div class="pip-secondary-actions">${btn('Заменить','journey-edit',next.id,'text-button')}${btn('Перенести','journey-move',next.id,'text-button')}${!paused?btn('Пауза','journey-pause','','text-button'):''}</div><div class="pip-speech">${pip()}<p><b>Пип рядом</b>${warning?'Давайте сначала посмотрим настройки и ограничения.':e(humor)}</p></div></section>`;
  }
  function shoppingCard() {
    if (!state().journey) return '';
    const items=shoppingList(state(), products()), left=items.filter(i=>!i.status).length;
    return `<section class="dash-panel shopping-preview"><span class="eyebrow">ОДНОЙ ЗАБОТОЙ МЕНЬШЕ</span><div class="panel-heading"><h2>Покупки <span class="count-pill">${left}</span></h2>${btn('Открыть →','journey-shopping','','text-button')}</div><p>${left?'Осталось проверить '+left+' поз. в списке.':'Всё для выбранного плана отмечено.'}</p><div class="shopping-mini">${items.slice(0,3).map(i=>`<span class="${i.status?'checked':''}">${i.status?'✓':'○'} ${e(i.name)}</span>`).join('')}</div><p class="small muted">Пип: «Список собрал. Пакеты понести пока не умею».</p></section>`;
  }
  function openPreview() {
    const s=state(), ps=journeyPlans(s), active=!!s.journey;
    const rows=active?ps:WEEK.map(([recipeId],i)=>({day:i+1,recipeId,title:starterRecipe(recipeId).name,status:'planned'}));
    modal('Первая неделя с Пипом', `<div class="pip-modal-heading">${pip()}<div><span class="eyebrow">В СВОЁМ ТЕМПЕ</span><h2>${active?'Ваша первая неделя':'Знакомства без суеты'}</h2><p class="muted">Меню из First 100 Days: семь дней, еда для захвата рукой и на ложке. Любой день можно перенести или заменить.</p></div></div><div class="week-overview">${rows.map(p=>`<div class="week-overview-row"><span class="day-number">${p.status==='done'?'✓':p.day}</span><div><b>${e(p.title)}</b><p class="small muted">${p.date?fmt(p.date):p.day===6?'Повторяем знакомое по плану книги':'Новое знакомство'}${p.status==='done'?' · в дневнике':''}</p></div>${starterRecipe(p.recipeId)?btn('Рецепт','starter-recipe',p.recipeId+':'+p.id,'text-button'):''}${active&&p.status==='planned'?btn('Изменить','journey-edit',p.id,'text-button'):''}</div>`).join('')}</div><p class="notice">Для начала прикорма примерно с 6 месяцев при готовности. Предлагаем еду для самостоятельного захвата и наполненную ложку. Грудное молоко или смесь продолжают оставаться основой питания.</p><details class="serving-details"><summary>Новые продукты и аллергены</summary><p>Нет универсального требования пробовать каждый продукт три дня. Новые продукты можно предлагать ежедневно; знакомые продолжают появляться в меню. Повтор манго в шестой день — часть рецептурного плана, а не обязательное ожидание.</p><p>Только один новый распространённый аллерген за один приём пищи. Переносимые аллергены продолжайте регулярно предлагать. Обязательной паузы на 2–3 дня для всех аллергенов тоже нет. Одна проба без реакции не подтверждает окончательную переносимость.</p><p>Если ранее была подозрительная реакция, повторную пробу согласуйте с врачом. При тяжёлой экземе или установленной пищевой аллергии нужен индивидуальный план введения.</p>${sourceLinks([['Новые продукты · INSPQ','https://www.inspq.qc.ca/en/tiny-tot/child/feeding/foods/how-to-introduce-foods'],['Аллергены · ASCIA','https://allergy.org.au/hp/prevention/infant-feeding-guidelines/']])}</details><div class="form-actions">${active?btn('Список покупок','journey-shopping'):btn('Настроить мою неделю','journey-setup')}${active?btn('К сегодняшнему дню','journey-home','','button secondary'):''}</div>`);
  }
  function setup() {
    const reason=restriction();
    modal('Начнём с удобного дня', `<h2>Ваша неделя с Пипом</h2><p class="muted">${e(state().child.name || 'Малыш')} · ${ageMonths(state().child.birth) ?? '—'} мес.</p>${reason?`<div class="notice warning">${e(reason)}</div><div class="form-actions">${btn('Открыть профиль','profile')}${btn('Уже пробовали продукты','import-foods','','button secondary')}</div>`:`<form id="journey-start-form"><label for="journey-start">Когда начнём?</label><input id="journey-start" type="date" name="date" required min="${today()}" value="${today()}"><label for="journey-time">Время в плане · необязательно</label><input id="journey-time" type="time" name="time" value="${e(state().settings.reminder)}"><p class="small muted">Время появится в плане. Напоминания подключаются отдельно через календарь.</p><label class="check"><input type="checkbox" name="confirmed" required><span>Я проверила готовность ребёнка, состав блюд, подходящую подачу и известные ограничения.</span></label><div class="form-actions"><button class="button">Добавить неделю в мой план</button>${btn('Уже пробовали продукты','import-foods','','text-button')}</div></form>`}`);
  }
  function recipe(value) {
    const [id,planId='']=value.split(':');
    const r=starterRecipe(id); if(!r)return;
    const selected=selectedPids(r,planId), plan=recipePlan(id,planId), warning=foodWarning(selected);
    modal('Рецепт с Пипом', `<div class="starter-recipe-heading"><span aria-hidden="true">${r.emoji}</span><div><span class="eyebrow">${e(r.subtitle)}</span><h2>${e(r.name)}</h2><p class="muted">${e(r.timing)}</p></div></div><p class="small muted">Solid Starts · First 100 Days · стр. ${r.page} · перевод рецепта</p>${nutritionBadges(recipeNutrition(r,selected))}${selected.includes('p157')?'<p class="small muted">С семенами конопли: железо, омега-3 (ALA) и омега-6. Метки описывают ингредиенты, а не норму на порцию.</p>':''}${warning?'<div class="notice urgent">В составе есть продукт с отмеченным ограничением. Обсудите дальнейшее введение с врачом.</div>':''}<div class="recipe-section"><h3>Что понадобится</h3><ul>${r.ingredients.map(i=>`<li>${e(i)}</li>`).join('')}</ul><p class="small muted">Это количество на приготовление. Ребёнку не нужно съедать всё.</p></div>${r.options.length?`<div class="recipe-section recipe-options"><h3>По желанию</h3><p class="small muted">${plan&&plan.status!=='planned'?'Состав сохранённого дня. Изменить запись можно в дневнике.':plan?'Выбранные добавки попадут в день '+plan.day+', покупки и запись результата.':'Отметьте добавки, которые используете. Они попадут в состав записи в дневнике.'}</p>${r.options.map(o=>`<button type="button" class="recipe-option ${selected.includes(o.pid)?'selected':''}" aria-pressed="${selected.includes(o.pid)}" data-action="recipe-option" data-id="${r.id}:${o.pid}:${plan?.id || ''}" ${plan&&plan.status!=='planned'?'disabled':''}><span aria-hidden="true">${selected.includes(o.pid)?'✓':'＋'}</span>${e(o.name)}</button>`).join('')}</div>`:''}<div class="recipe-section"><h3>Готовим</h3><ol class="recipe-steps">${r.steps.map(step=>`<li>${e(step)}</li>`).join('')}</ol></div><div class="recipe-section recipe-serving"><h3>Как предложить малышу</h3><p>${e(r.serving)}</p></div><div class="notice">Ребёнок сидит вертикально и ест под постоянным присмотром взрослого. Учитывайте его навыки и сигналы насыщения.</div><p class="small muted">${e(r.note)}</p><details class="serving-details recipe-section"><summary>Хранение и заготовки</summary><p>Готовую еду быстро охладите, желательно за 1–2 часа. Используйте из холодильника в течение 2 дней; для более долгого хранения заморозьте отдельные порции. Размораживайте в холодильнике и используйте в течение 24 часов. Разогревайте только один раз до горячего состояния по всему объёму, затем остудите. Остатки из тарелки, из которой ребёнок ел, не сохраняйте.</p>${sourceLinks([['Хранение детской еды · NHS','https://www.nhs.uk/best-start-in-life/baby/weaning/safe-weaning/storing-and-reheating-food/']])}</details><details class="serving-details recipe-section"><summary>О рецепте и подаче</summary><p>Solid Starts, First 100 Days (2023), стр. ${r.page}: ${e(r.originalTitle)}. Перевод рецепта для приложения; подсказки Пипа добавлены отдельно. Для овощей выбран мягкий вариант, для манго — мякоть. Правила хранения приведены отдельно по NHS.</p>${sourceLinks(r.sources)}</details><div class="form-actions">${btn(state().journey?'К моей неделе':'Посмотреть неделю','journey-preview')}${plan?.status==='done'?btn('Открыть запись','edit-log',plan.logId,'button secondary'):btn('Записать в дневник','starter-log',r.id+':'+(plan?.id || ''),'button secondary')}</div>`);
  }
  function toggleRecipeOption(value) {
    const [id,pid,planId='']=value.split(':'), r=starterRecipe(id);
    if(!r || !r.options.some(o=>o.pid===pid))return;
    const p=recipePlan(id,planId);
    if((planId&&!p)||(p&&p.status!=='planned'))return;
    const selected=selectedPids(r,planId);
    if(!selected.includes(pid) && foodWarning([pid])) {toast('У этой добавки есть отмеченное ограничение.');return;}
    const updated=recipePids(r,selected.includes(pid)?selected.filter(x=>x!==pid):[...selected,pid]);
    if(p){p.pids=updated;if(!save())return;}else recipeDrafts.set(id,updated);
    recipe(id+':'+(p?.id || ''));
  }
  function shopping() {
    const items=shoppingList(state(),products());
    modal('Покупки на неделю', `<h2>Список уже собран</h2><p class="muted">Отметьте, что есть дома. Количества — объём покупки, не порция ребёнка.</p><div class="shopping-list">${items.map(i=>`<article class="shopping-row ${i.status?'checked':''}"><div><h3>${e(i.name)}</h3><b class="small">${e(i.amount)}</b><p class="small muted">${e(i.detail)}</p></div><div class="shopping-actions">${btn('Есть дома','shopping-have',i.id,`chip ${i.status==='have'?'active':''}`)}${btn('Куплено','shopping-bought',i.id,`chip ${i.status==='bought'?'active':''}`)}</div></article>`).join('') || '<p class="muted">Добавьте блюда в неделю — здесь появятся покупки.</p>'}</div><div class="pip-speech">${pip()}<p>План готов. Совещание с холодильником можно закрывать.</p></div><div class="form-actions">${btn('Скопировать список','shopping-copy','','button secondary')}${btn('Изменить план','journey-preview','','text-button')}</div>`);
  }
  function day(id) {
    const p=journeyPlans(state()).find(p=>p.id===id);if(!p)return;
    modal('День '+p.day, `<h2>${e(p.title)}</h2><p class="muted">${fmt(p.date)} · ${p.time || 'В удобное время'}</p><p>${p.status==='done'?'Результат сохранён в дневнике.':p.date>today()?'Этот день ещё впереди. Рецепт и состав можно посмотреть заранее.':'Предложите еду в удобное время и отметьте, как прошло.'}</p><div class="food-chips">${p.pids.map(id=>btn(e(products().find(p=>p.id===id)?.name || 'Продукт'),'product',id,'food-chip')).join('')}</div><div class="form-actions">${starterRecipe(p.recipeId)?btn('Как приготовить','starter-recipe',p.recipeId+':'+p.id,'button secondary'):''}${p.status==='done'?btn('Открыть запись','edit-log',p.logId):p.date<=today()&&!state().journey.paused&&nextJourneyPlan(state())?.id===p.id?btn('Отметить результат','plan-result',p.id):''}${p.status==='planned'?btn('Заменить','journey-edit',p.id,'text-button')+btn('Перенести','journey-move',p.id,'text-button'):''}</div>`);
  }
  function edit(id) {
    const p=journeyPlans(state()).find(p=>p.id===id&&p.status==='planned'); if(!p)return;
    modal('Изменить день', `<h2>День ${p.day} · ${fmt(p.date)}</h2><form id="journey-edit-form" data-id="${p.id}"><label for="journey-recipe">Что предложим?</label><select id="journey-recipe" name="recipe">${STARTER_RECIPES.map(r=>`<option value="${r.id}" ${r.id===p.recipeId?'selected':''}>${e(r.name)}${r.pids.some(id=>status(state(),id)==='new')?' · ещё не пробовали':''}</option>`).join('')}</select><p class="small muted">Замена обновит этот день и покупки. Проверьте состав: новый продукт — новое знакомство.</p><label for="journey-edit-time">Время · необязательно</label><input type="time" id="journey-edit-time" name="time" value="${e(p.time)}"><div class="form-actions"><button class="button">Сохранить</button>${btn('Выбрать другие продукты','plan-edit',p.id,'button secondary')}</div></form>`);
  }
  function move(id) {
    const p=journeyPlans(state()).find(p=>p.id===id&&p.status==='planned'); if(!p)return;
    const min=p.date>=today()?shiftDate(p.date,1):today();
    modal('Перенести день', `<h2>У завтра тоже есть ложка</h2><p class="muted">Перенесём этот и оставшиеся дни маршрута. Записи в дневнике и ваши отдельные планы останутся на своих датах.</p><form id="journey-move-form" data-id="${p.id}"><label for="journey-new-date">Продолжить с</label><input type="date" id="journey-new-date" name="date" min="${min}" value="${min}" required><button class="button recipe-section">Перенести оставшиеся дни</button></form>`);
  }
  function setShopping(id,value) {
    if(!state().journey||!shoppingList(state(),products()).some(i=>i.id===id))return;
    if(state().journey.shopping[id]===value)delete state().journey.shopping[id]; else state().journey.shopping[id]=value;
    if(save()) shopping();
  }
  const actions={
    'recipe-option':toggleRecipeOption,
    'journey-preview':openPreview,'journey-setup':setup,'journey-shopping':shopping,'starter-recipe':recipe,
    'journey-home':()=>jumpHome(), 'journey-manual':()=>{ctx.home(today());ctx.planForm();},
    'journey-day':day,
    'journey-edit':edit,'journey-move':move,
    'starter-log':value=>{const [id,planId='']=value.split(':'),r=starterRecipe(id),p=recipePlan(id,planId);if(r)ctx.logForm('',selectedPids(r,planId),p?.id===nextJourneyPlan(state())?.id && p?.date<=today() && !state().journey?.paused?p:null);},
    'journey-pause':()=>{if(state().journey){state().journey.paused=true;if(save())toast('Маршрут на паузе. Продолжим, когда удобно.');}},
    'journey-resume':()=>{const p=nextJourneyPlan(state());if(!p)return;if(p.date<today())moveJourney(state(),p.id,today());state().journey.paused=false;if(save())jumpHome(p.date);},
    'shopping-have':id=>setShopping(id,'have'),'shopping-bought':id=>setShopping(id,'bought'),
    'shopping-copy':async()=>{const text='Покупки на неделю с Пипом\n'+shoppingList(state(),products()).map(i=>`${i.status?'✓':'○'} ${i.name} — ${i.amount}`).join('\n')+'\nОбъём покупки, не порция ребёнка.';try{await navigator.clipboard.writeText(text);toast('Список скопирован');}catch{modal('Ваш список',`<h2>Скопируйте список</h2><textarea readonly aria-label="Список покупок для копирования" rows="12">${e(text)}</textarea>`);}},
  };
  function submit(form,f) {
    const get=k=>String(f.get(k)||'').trim();
    if(form.id==='journey-start-form') {
      if(!f.has('confirmed'))return true;
      if(startJourney(state(),products(),get('date'),get('time'))) {if(save()){jumpHome(get('date'));toast('Неделя готова. Начинаем в своём темпе.');}}else toast('Проверьте профиль, ограничения и дату начала.');
      return true;
    }
    if(form.id==='journey-move-form') {if(moveJourney(state(),form.dataset.id,get('date'))){if(save()){jumpHome(get('date'));toast('Перенесли. У завтра тоже есть ложка.');}}else toast('Выберите более позднюю дату.');return true;}
    if(form.id==='journey-edit-form') {
      const p=journeyPlans(state()).find(p=>p.id===form.dataset.id&&p.status==='planned'),r=starterRecipe(get('recipe'));
      if(!p||!r)return true;
      if(!validTime(get('time'))){toast('Проверьте время.');return true;}
      if(r.pids.some(id=>{const food=products().find(p=>p.id===id);return !food||blocked(state(),food,products());})){toast('У этого продукта есть отмеченное ограничение.');return true;}
      p.pids=recipePids(r,p.recipeId===r.id?p.pids:[]);p.recipeId=r.id;p.title=r.name;p.time=get('time');
      if(save()){close();toast('Блюдо и список покупок обновлены.');}return true;
    }
    return false;
  }
  const recipeShelf=()=>`<section class="starter-shelf"><div class="panel-heading"><div><span class="eyebrow">ГОТОВИМ С ПИПОМ</span><h2>Первая неделя из книги</h2><p class="small muted">Переводы рецептов Solid Starts · First 100 Days, стр. 18–24</p></div>${btn('План недели →','journey-preview','','text-button')}</div><div class="starter-recipes">${STARTER_RECIPES.map(r=>`<button class="starter-recipe-tile" data-action="starter-recipe" data-id="${r.id}"><span class="recipe-tile-emoji" aria-hidden="true">${r.emoji}</span><b>${e(r.name)}</b><small>${e(r.subtitle)}</small><span class="recipe-tile-link">Открыть рецепт →</span></button>`).join('')}</div></section>`;
  return {card,shoppingCard,actions,submit,recipeShelf};
}

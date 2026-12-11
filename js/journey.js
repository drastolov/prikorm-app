import { ageMonths, blocked, today, uuid, tasted } from './core.js';
import { LATER_RECIPES, LATER_WEEKS } from './journey-recipes.js';
import { shiftDate, validDay, validTime } from './planner.js';

// Russian recipe translation from the user's First 100 Days PDF, pp. 18–24.
// Selected serving variants and source differences: content/journey/first-week-review.md.
const buy = (id, name, quantity, unit, detail, shared = true) => ({ id, name, quantity, unit, detail, shared });
const broccoli = buy('pip-broccoli', 'Брокколи', 1, 'кочан', 'На первый и пятый дни. Можно взять свежие или замороженные крупные соцветия.');
const cauliflower = buy('pip-cauliflower', 'Цветная капуста', 1, 'кочан', 'Можно взять свежие или замороженные крупные соцветия.');
const mango = buy('pip-mango', 'Спелое манго', 1, 'шт.', 'Мякоть должна легко сминаться между пальцами.', false);
const oats = buy('pip-oats', 'Овсяные хлопья быстрого приготовления', 1, 'упаковка', 'Без добавленного сахара. ½ мерного стакана для основного рецепта; часть готовой каши можно оставить для фруктовых блюд.');
const oil = buy('pip-oil', 'Оливковое масло', 0.5, 'ч. л.', 'Для выбранных блюд; это количество на приготовление.', false);
const seeds = { pid:'p157', name:'Очищенные семена конопли · 1 ч. л. (3 г)', nutrition:['iron','omega3','omega6'], shopping:buy('pip-hemp','Очищенные семена конопли',3,'г','Очищенные пищевые семена (hemp hearts). Добавка по желанию; вмешать во влажную еду.',false) };
const olive = { pid:'p171', name:'Оливковое масло · ½ ч. л.', nutrition:[], shopping:oil };
const porridge = { pid:'p86', name:'Готовая овсянка · ¼ стакана (60 мл)', nutrition:['fiber'], shopping:oats };
const sources = slug => [['Solid Starts · подача продукта', 'https://solidstarts.com/foods/'+slug+'/']];
const cauliflowerSteps = [
  'Вымойте капусту и отделите соцветия от основного стебля. Для захвата оставьте крупные соцветия с верхушкой примерно шириной в три соседних пальца взрослого; стебель разрежьте вдоль.',
  'Положите 1 мерный стакан (240 мл) соцветий в паровую корзину над небольшим количеством воды. Остальную капусту уберите для другого приготовления.',
  'Накройте и готовьте на пару до мягкости: ориентировочно 10 минут на плите. Соцветия должны легко разминаться; время зависит от их размера.',
  'Оставьте крупное мягкое соцветие целым, а несколько небольших разомните вилкой почти до однородности. Небольшая текстура допустима.',
  'Если выбрали добавки, вмешайте очищенные семена конопли и масло в размятую часть. Остудите перед подачей.',
];
export const STARTER_RECIPES = [
  { id:'pip-broccoli', name:'Брокколи двумя способами', subtitle:'Крупное соцветие + размятая брокколи', emoji:'🥦', pids:['p0'], timing:'15 минут', page:18, originalTitle:'Broccoli Two Ways',
    ingredients:['1 кочан брокколи; для приготовления сегодня — 1 мерный стакан (240 мл) соцветий.'], options:[seeds,olive],
    steps:[
      'Вымойте брокколи. Отделите соцветия от основного стебля, оставив у каждого часть ножки. Верхушка крупного соцветия — примерно шириной в три соседних пальца взрослого; стебель разрежьте вдоль.',
      'Поместите 1 мерный стакан (240 мл) соцветий в паровую корзину над небольшим количеством воды. Остаток сырой брокколи уберите для следующих блюд.',
      'Накройте и готовьте на пару до мягкости: ориентировочно 10 минут на плите. Проверьте, что соцветия легко разминаются; одного таймера недостаточно.',
      'Оставьте крупное мягкое соцветие, а небольшие разомните вилкой почти до однородности. Небольшая текстура допустима.',
      'По желанию вмешайте выбранные семена конопли и оливковое масло в размятую часть. Остудите.',
    ],
    serving:'Предложите крупное мягкое соцветие для захвата рукой и размятую брокколи на заранее наполненной ложке. Держите ложку перед ребёнком: пусть сам возьмёт её и поднесёт ко рту.',
    note:'Предложите оба варианта и дайте малышу выбрать, что взять.', nutrition:['fiber'], shopping:[broccoli], sources:sources('broccoli') },
  { id:'pip-mango', name:'Манго двумя способами', subtitle:'Мягкие дольки + мякоть на ложке', emoji:'🥭', pids:['p52'], timing:'5 минут', page:19, originalTitle:'Mango or Banana Two Ways',
    ingredients:['1 спелое манго.'], options:[seeds],
    steps:[
      'Вымойте, обсушите и очистите манго. Срежьте мякоть по обе стороны косточки.',
      'Нарежьте половинки длинными толстыми дольками размером примерно с два соседних пальца взрослого. Мякоть должна легко сминаться при лёгком нажатии между пальцами.',
      'Разомните 2–3 дольки для подачи на ложке. Остальные мягкие дольки оставьте для самостоятельного захвата или уберите на хранение.',
      'Если выбрали семена конопли, добавьте их к размятой мякоти.',
    ],
    serving:'Предложите мягкую длинную дольку и ложку с размятым манго. Дайте ребёнку самому взять еду. Мелкие кубики не заменяют крупные мягкие дольки на старте.',
    note:'Здесь выбран вариант с мякотью без косточки. Манго можно заменить бананом; выберите замену в плане.', nutrition:['fiber'], shopping:[mango], sources:sources('mango') },
  { id:'pip-cauliflower', name:'Цветная капуста двумя способами', subtitle:'Мягкое соцветие + капуста на ложке', emoji:'🥬', pids:['p1'], timing:'15 минут', page:20, originalTitle:'Cauliflower Two Ways',
    ingredients:['1 кочан цветной капусты; для приготовления сегодня — 1 мерный стакан (240 мл) соцветий.'], options:[seeds,olive], steps:cauliflowerSteps,
    serving:'Дайте ребёнку крупное мягкое соцветие для захвата и наполненную ложку с размятой капустой. Не вкладывайте ложку в рот: малыш берёт её сам.',
    note:'Для пятого дня можно сохранить сырые соцветия и приготовить их перед едой.', nutrition:['fiber'], shopping:[cauliflower], sources:sources('cauliflower') },
  { id:'pip-oats', name:'Овсянка двумя способами', subtitle:'Мягкий шарик + каша на ложке', emoji:'🥣', pids:['p86'], timing:'15 минут', page:21, originalTitle:'Oatmeal Two Ways',
    ingredients:['½ мерного стакана хлопьев быстрого приготовления (120 мл по объёму).','¾ стакана воды (180 мл).'], options:[seeds],
    steps:[
      'Насыпьте хлопья быстрого приготовления без добавленного сахара в миску. Используйте вид хлопьев, который допускает запаривание; для других хлопьев следуйте способу варки на упаковке.',
      'Доведите воду до кипения, залейте хлопья и перемешайте. Оставьте примерно на 10 минут, чтобы каша загустела и остыла.',
      'Возьмите ложку густой каши с горкой — около 2 столовых ложек (30 мл) — и сформуйте мягкий шарик. Он должен оставаться влажным и мягким. Если каша не держит форму, дайте ей загустеть.',
      'Немного оставшейся каши положите в детскую миску. При необходимости добавьте ложку воды, чтобы сделать эту часть менее густой.',
      'Если выбрали семена конопли, вмешайте их в кашу. Проверьте температуру перед подачей.',
    ],
    serving:'Поставьте перед ребёнком мягкий овсяный шарик и миску с кашей. Можно наполнить ложку и предложить малышу взять её самостоятельно.',
    note:'Количество рассчитано на приготовление, а не на обязательную порцию. До года не добавляйте мёд. Метка железа появляется при добавлении семян; обычные хлопья не считаются обогащённой детской кашей.', nutrition:['fiber'], shopping:[oats], sources:sources('oatmeal') },
  { id:'pip-beans', name:'Брокколи с белой фасолью', subtitle:'Маленькое дерево в фасоли', emoji:'🫘', pids:['p0','p130','p171'], timing:'5 минут с готовыми соцветиями', page:22, originalTitle:'Broccoli or Cauliflower Florets + Mashed Cannellini Beans',
    ingredients:['½ мерного стакана мягко приготовленных соцветий брокколи (120 мл).','¼ стакана полностью приготовленной или консервированной белой фасоли каннеллини (56 г).','½ ч. л. оливкового масла.'], options:[],
    steps:[
      'Приготовьте соцветия брокколи на пару до мягкости, как в первом рецепте. Если берёте заготовку, соблюдайте срок хранения и разогрейте её только один раз, затем остудите.',
      'Промойте готовую фасоль. Остаток консервированной фасоли переложите из банки в закрывающийся контейнер.',
      'Разомните фасоль с оливковым маслом почти до однородности. Небольшая текстура допустима, но целых фасолин и крупных кусочков оставаться не должно.',
      'Поставьте самое крупное мягкое соцветие в размятую фасоль, чтобы ребёнку было удобно за него взяться.',
    ],
    serving:'Предложите соцветие и фасоль для самостоятельной еды. Можно наполнить ложку размятой фасолью и дать ребёнку взять её из вашей руки.',
    note:'Брокколи можно заменить цветной капустой. Готовую брокколи первого дня не храните до пятого в холодильнике: приготовьте свежую или заранее заморозьте отдельную порцию.', nutrition:['iron','fiber'], shopping:[broccoli,buy('pip-beans','Белая фасоль каннеллини',56,'г готовой','Готовая или консервированная; промыть. В рецепте — ¼ стакана.'),oil], sources:[...sources('cannellini-beans'),...sources('broccoli')] },
  { id:'pip-mango-repeat', name:'Манго снова — можно с овсянкой', subtitle:'Знакомый вкус, новые движения', emoji:'🥭', pids:['p52'], timing:'5 минут', page:23, originalTitle:'Mango Two Ways',
    ingredients:['1 спелое манго.'], options:[seeds,porridge],
    steps:[
      'Очистите манго и срежьте мякоть с косточки. Разрежьте половинки на длинные толстые дольки размером примерно с два соседних пальца взрослого. Проверьте мягкость мякоти между пальцами.',
      'Разомните 1–2 дольки. Если выбрали семена конопли, вмешайте их в мякоть.',
      'Если выбрали овсянку, добавьте ¼ стакана (60 мл) готовой каши в размятое манго. Используйте свежую кашу или заготовку с соблюдением срока хранения.',
    ],
    serving:'Предложите мягкую дольку и размятое манго, отдельно или с выбранной овсянкой. Дайте ребёнку самостоятельно брать еду рукой и ложкой.',
    note:'Манго снова появляется в меню. Обязательной паузы перед следующим новым продуктом нет. Выбран вариант с мякотью без косточки.', nutrition:['fiber'], shopping:[mango], sources:sources('mango') },
  { id:'pip-apple', name:'Тушёное яблоко двумя способами', subtitle:'Мягкая половинка + яблоко на ложке', emoji:'🍎', pids:['p48'], timing:'20 минут', page:24, originalTitle:'Stewed Apple Two Ways',
    ingredients:['1 яблоко любого сорта.','1 стакан воды (240 мл).'], options:[seeds,porridge],
    steps:[
      'Вымойте и очистите яблоко, разрежьте пополам. Удалите сердцевину, семена и плодоножку.',
      'Положите половинки в небольшую кастрюлю и добавьте 1 стакан воды (240 мл). Накройте крышкой.',
      'Доведите до кипения, убавьте огонь и готовьте при слабом кипении примерно 10 минут. Время зависит от размера: готовое яблоко должно легко прокалываться вилкой.',
      'Достаньте обе половинки. Одну оставьте целой, вторую разомните в миске. Если выбрали овсянку, вмешайте её в размятое яблоко.',
      'Остудите. Если выбрали семена конопли, добавьте их в размятую часть.',
    ],
    serving:'Предложите мягкую приготовленную половинку и размятое яблоко на наполненной ложке. Пусть малыш сам выбирает, что взять. Сырая твёрдая половинка не подходит для этого рецепта.',
    note:'Оставшуюся жидкость от приготовления можно использовать для каши. Яблоко здесь обязательно готовят до мягкости.', nutrition:['fiber'], shopping:[buy('pip-apple','Яблоко',1,'шт.','Любой сорт; для тушения до мягкости.',false)], sources:sources('apple') },
];
// Substitutions explicitly offered in the PDF, without changing its seven-day menu.
STARTER_RECIPES.push({ ...STARTER_RECIPES[4], id:'pip-beans-cauliflower', name:'Цветная капуста с белой фасолью', pids:['p1','p130','p171'],
  ingredients:STARTER_RECIPES[4].ingredients.map(t=>t.replace('брокколи','цветной капусты')),
  steps:STARTER_RECIPES[4].steps.map(t=>t.replace('брокколи','цветной капусты').replace('первом рецепте','рецепте третьего дня')),
  note:'Вариант пятого дня с цветной капустой. Используйте свежеприготовленные соцветия или заготовку с соблюдением срока хранения.',
  shopping:[cauliflower,...STARTER_RECIPES[4].shopping.slice(1)], sources:[...sources('cannellini-beans'),...sources('cauliflower')] });
STARTER_RECIPES.push({ id:'pip-banana', name:'Банан двумя способами', subtitle:'Мягкая замена манго', emoji:'🍌', pids:['p50'], timing:'5 минут', page:19, originalTitle:'Mango or Banana Two Ways · banana substitution',
  ingredients:['1 спелый мягкий банан.'], options:[], steps:['Очистите банан. Оставьте крупную половинку для захвата рукой.','Другую половинку разомните вилкой и положите на ложку.'],
  serving:'Предложите мягкую половинку и наполненную ложку: малыш берёт еду сам.', note:'Это замена манго, предложенная в рецепте второго дня.', nutrition:['fiber'], shopping:[buy('pip-banana','Банан',1,'шт.','Спелый и мягкий.',false)], sources:sources('banana') });
export const WEEK = [
  ['pip-broccoli', 'Сегодня маленькое дерево выходит на сцену.'],
  ['pip-mango', 'Манго скользит. У него, видимо, свои планы.'],
  ['pip-cauliflower', 'У вчерашнего дерева появилась светлая родственница.'],
  ['pip-oats', 'Шеф разрешает есть руками. Ложка может наблюдать.'],
  ['pip-beans', 'Посадили дерево в фасоль. Садоводство пошло на пользу обеду.'],
  ['pip-mango-repeat', 'Манго вернулось. Хорошим гостям мы рады.'],
  ['pip-apple', 'Неделя открытий. Яблоко — на бис.'],
];
STARTER_RECIPES.push(...LATER_RECIPES);
export const WEEKS=[{number:1,title:'Маленькие руки, большие открытия',description:'Семь первых дней: мягкие овощи, фрукты и овсянка. Руками и самостоятельно с ложки.',days:WEEK},...LATER_WEEKS];
export const weekNumber=day=>Math.ceil(day/7);
export const weekPlans=(state,week)=>journeyPlans(state).filter(p=>weekNumber(p.day)===week);
export const nextWeekNumber=state=>Math.max(0,...journeyPlans(state).map(p=>weekNumber(p.day)))+1;
export const weekStartDate=state=>journeyPlans(state).reduce((date,p)=>p.date>=date?shiftDate(p.date,1):date,today());
export function newRecipeAllergens(state, products, pids) {
  const known=new Set(state.logs.filter(tasted).flatMap(l=>l.pids).map(id=>products.find(p=>p.id===id)?.alg).filter(Boolean));
  return [...new Set(pids.map(id=>products.find(p=>p.id===id)?.alg).filter(Boolean))].filter(alg=>!known.has(alg));
}
export function recipePids(recipe, selected = []) {
  return [...new Set([...recipe.pids, ...recipe.options.filter(o=>selected.includes(o.pid)).map(o=>o.pid)])];
}
export function recipeNutrition(recipe, selected = []) {
  return [...new Set([...recipe.nutrition, ...recipe.options.filter(o=>selected.includes(o.pid)).flatMap(o=>o.nutrition)])];
}
export const starterRecipe = id => STARTER_RECIPES.find(r => r.id === id);
export function validJourney(j) {
  return j === null || !!(j && typeof j === 'object' && !Array.isArray(j) &&
    typeof j.id === 'string' && /^[\w-]{1,100}$/.test(j.id) && validDay(j.startDate) && typeof j.paused === 'boolean' &&
    j.shopping && typeof j.shopping === 'object' && !Array.isArray(j.shopping) && Object.keys(j.shopping).length <= 1000 &&
    Object.entries(j.shopping).every(([key, value]) => /^[\w-]{1,100}$/.test(key) && ['have', 'bought'].includes(value)));
}
export function starterEligibility(state, products, week=1) {
  if ((ageMonths(state.child.birth) ?? 0) < 6 || !state.settings.ready) return 'Укажите дату рождения и проверьте признаки готовности в профиле. Этот маршрут — для начала прикорма примерно с 6 месяцев.';
  if (!(WEEKS.find(w=>w.number===week))) return 'Неделя недоступна.';
  if (WEEKS.find(w=>w.number===week).days.map(([id])=>starterRecipe(id)).some(r => r.pids.some(id => { const p = products.find(p => p.id === id); return !p || blocked(state, p, products); }))) return 'В маршруте есть продукт с отмеченным ограничением. Выберите свой план с учётом рекомендаций специалиста.';
  return '';
}
export function startJourney(state, products, date = today(), time = '') {
  if(state.journey)return false;
  return addJourneyWeek(state,products,1,date,time);
}
export function addJourneyWeek(state,products,week,date=weekStartDate(state),time='') {
  const config=WEEKS.find(w=>w.number===week);
  if(!config || starterEligibility(state,products,week) || !validDay(date) || date<weekStartDate(state) || !validTime(time) || state.plans.length>4993 || (state.journey && week<nextWeekNumber(state)))return false;
  if(!state.journey) state.journey={id:uuid(),startDate:date,paused:false,shopping:{}};
  config.days.forEach(([recipeId],index)=>{
    const r=starterRecipe(recipeId);
    state.plans.push({id:uuid(),journeyId:state.journey.id,day:(week-1)*7+index+1,recipeId,title:r.name,date:shiftDate(date,index),time,pids:[...r.pids],status:'planned',logId:''});
  });
  return true;
}
export function addFamilyMeal(state,products) {
  const day=weekPlans(state,3).find(p=>p.day===19&&!p.extra),r=starterRecipe('pip-antipasto');
  if(!day || day.date<today() || state.plans.length>=5000 || journeyPlans(state).some(p=>p.recipeId===r.id) || r.pids.some(id=>blocked(state,products.find(p=>p.id===id),products))) return false;
  state.plans.push({id:uuid(),journeyId:state.journey.id,day:19,extra:true,recipeId:r.id,title:r.name,date:day.date,time:'',pids:[...r.pids],status:'planned',logId:''});
  return true;
}
export const journeyPlans = state => state.journey ? state.plans.filter(p => p.journeyId === state.journey.id).sort((a,b) => a.day - b.day || Number(!!a.extra)-Number(!!b.extra)) : [];
export const nextJourneyPlan = state => journeyPlans(state).find(p => p.status === 'planned');
export function moveJourney(state, id, date) {
  const plan = journeyPlans(state).find(p => p.id === id && p.status === 'planned');
  if (!plan || !validDay(date) || date < today() || date <= plan.date) return false;
  const delta = Math.round((Date.parse(date+'T12:00:00Z') - Date.parse(plan.date+'T12:00:00Z')) / 86400000);
  for (const p of journeyPlans(state)) if (p.day >= plan.day && p.status === 'planned') p.date = shiftDate(p.date,delta);
  return true;
}
export function shoppingList(state, products, week=1) {
  const list = new Map();
  const add = item => {
    if(item.id==='pip-oil' && item.unit==='ч. л.') item={...item,quantity:item.quantity*5,unit:'мл'};
    const old = list.get(item.id);
    list.set(item.id, {...item, quantity:old ? (item.shared ? Math.max(old.quantity,item.quantity) : old.quantity+item.quantity) : item.quantity});
  };
  for (const p of weekPlans(state,week).filter(p => p.status !== 'skipped')) {
    const r = starterRecipe(p.recipeId);
    if (r) {
      r.shopping.forEach(add);
      r.options.filter(o=>p.pids.includes(o.pid)).forEach(o=>add(o.shopping));
    } else for (const id of p.pids) {
      const product = products.find(p => p.id === id);
      if (product) add({id,name:product.name,quantity:1,unit:'',shared:true,detail:'Количество — по вашему рецепту.'});
    }
  }
  return [...list.values()].map(item => ({...item, id:week===1?item.id:`w${week}-${item.id}`, amount:item.unit ? `${new Intl.NumberFormat('ru-RU').format(item.quantity)} ${item.unit}` : 'По вашему рецепту', status:state.journey?.shopping[week===1?item.id:`w${week}-${item.id}`] || ''}));
}

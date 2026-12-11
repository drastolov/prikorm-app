import { ageMonths, blocked, today, uuid } from './core.js';
import { shiftDate, validDay, validTime } from './planner.js';

// Own recipe copy. Evidence and limits: content/journey/first-week-review.md.
export const STARTER_RECIPES = [
  { id: 'pip-oats', name: 'Овсяная каша', subtitle: 'Первое знакомство', emoji: '🥣', pids: ['p86'], timing: 'По инструкции на упаковке',
    ingredients: 'Однозлаковая детская овсяная каша, обогащённая железом, без добавленного сахара. Вода или привычное молоко — если это допускает инструкция упаковки.',
    steps: ['Проверьте состав: дополнительные новые ингредиенты лучше не объединять с первым знакомством с овсом.', 'Приготовьте кашу по инструкции именно вашей упаковки. Если используете смесь, сначала приготовьте её по инструкции производителя.', 'Размешайте до однородной консистенции, подходящей навыкам ребёнка. Проверьте температуру перед подачей.'],
    note: 'Количество на упаковке — рецепт приготовления, а не обязательная порция. В дневнике сохраняется знакомство с овсом. Железо добавлено только в обогащённую кашу; обычная овсянка — другой продукт.',
    nutrition: ['iron'], shopping: { id: 'pip-oats', name: 'Детская овсяная каша с железом', amount: '1 небольшая упаковка', detail: 'Однозлаковая, без добавленного сахара. Проверьте состав и возраст на упаковке.' },
    sources: [['Приготовление каши · Toronto Public Health', 'https://www.toronto.ca/community-people/children-parenting/pregnancy-and-parenting/parenting/feeding-your-child/feeding-your-infant/making-your-own-baby-food/'], ['Железо в прикорме · CDC', 'https://www.cdc.gov/infant-toddler-nutrition/vitamins-minerals/iron.html']] },
  { id: 'pip-broccoli', name: 'Пюре из брокколи', subtitle: 'Маленькое дерево', emoji: '🥦', pids: ['p0'], timing: 'Около 15 минут',
    ingredients: 'Соцветия брокколи. При необходимости — немного привычного грудного молока или правильно приготовленной смеси.',
    steps: ['Промойте брокколи, отделите соцветия.', 'Варите соцветия до мягкости, ориентировочно 8 минут. Они должны легко разминаться вилкой.', 'Слейте воду и измельчите. Если пюре слишком густое, добавьте немного привычного молока. Остудите и проверьте температуру.'],
    note: 'Знакомую кашу можно предложить отдельно. При записи отметьте только те продукты, которые действительно предлагали.',
    nutrition: ['fiber'], shopping: { id: 'pip-broccoli', name: 'Брокколи', amount: 'Около 300 г', detail: 'Свежая или замороженная без добавок. Это объём покупки, не порция.' },
    sources: [['Приготовление брокколи · NHS', 'https://www.nhs.uk/best-start-in-life/baby/recipes-and-meal-ideas/broccoli/']] },
  { id: 'pip-beef', name: 'Пюре из говядины', subtitle: 'Знакомство с мясом', emoji: '🥩', pids: ['p105'], timing: 'До полной готовности и мягкости',
    ingredients: 'Нежирная говядина без костей и жёстких жил. Немного воды или жидкости от приготовления.',
    steps: ['Удалите кости, жёсткие жилы и лишний жир. Нарежьте мясо для приготовления.', 'Сварите или потушите в воде до полной готовности и мягкости. Не добавляйте соль и бульонные кубики.', 'Измельчите с небольшим количеством воды или жидкости от приготовления. Получите мягкую однородную текстуру без сухих волокон. Остудите перед подачей.'],
    note: 'Знакомую брокколи можно предложить отдельно. Количество в списке покупок рассчитано на приготовление и заготовки, не на один приём пищи.',
    nutrition: ['iron'], shopping: { id: 'pip-beef', name: 'Нежирная говядина', amount: 'Около 150 г', detail: 'Без костей и жёстких жил; для приготовления и заготовок.' },
    sources: [['Приготовление мяса · Toronto Public Health', 'https://www.toronto.ca/community-people/children-parenting/pregnancy-and-parenting/parenting/feeding-your-child/feeding-your-infant/making-your-own-baby-food/']] },
];
export const WEEK = [
  ['pip-oats', 'Ложка готова. Торжественную речь можно пропустить.'],
  ['pip-oats', 'Знакомое меню. Шеф сегодня без совещаний.'],
  ['pip-oats', 'У каши уже постоянная прописка в меню.'],
  ['pip-broccoli', 'Сегодня маленькое дерево выходит на сцену.'],
  ['pip-broccoli', 'Меньше кастрюль — больше свободных рук.'],
  ['pip-broccoli', 'Рецепт уже знаком. Можно не репетировать.'],
  ['pip-beef', 'Фанфары тихие: вдруг кто-то спит.'],
];
export const starterRecipe = id => STARTER_RECIPES.find(r => r.id === id);
export function validJourney(j) {
  return j === null || !!(j && typeof j === 'object' && !Array.isArray(j) &&
    typeof j.id === 'string' && /^[\w-]{1,100}$/.test(j.id) && validDay(j.startDate) && typeof j.paused === 'boolean' &&
    j.shopping && typeof j.shopping === 'object' && !Array.isArray(j.shopping) && Object.keys(j.shopping).length <= 1000 &&
    Object.entries(j.shopping).every(([key, value]) => /^[\w-]{1,100}$/.test(key) && ['have', 'bought'].includes(value)));
}
export function starterEligibility(state, products) {
  if ((ageMonths(state.child.birth) ?? 0) < 6 || !state.settings.ready) return 'Укажите дату рождения и проверьте признаки готовности в профиле. Этот маршрут — для начала прикорма примерно с 6 месяцев.';
  if (STARTER_RECIPES.some(r => r.pids.some(id => { const p = products.find(p => p.id === id); return !p || blocked(state, p, products); }))) return 'В маршруте есть продукт с отмеченным ограничением. Выберите свой план с учётом рекомендаций специалиста.';
  return '';
}
export function startJourney(state, products, date = today(), time = '') {
  if (state.journey || starterEligibility(state, products) || !validDay(date) || date < today() || !validTime(time) || state.plans.length > 4993) return false;
  const id = uuid();
  state.journey = { id, startDate: date, paused: false, shopping: {} };
  WEEK.forEach(([recipeId], index) => {
    const r = starterRecipe(recipeId);
    state.plans.push({id:uuid(), journeyId:id, day:index+1, recipeId, title:r.name, date:shiftDate(date,index), time, pids:[...r.pids], status:'planned', logId:''});
  });
  return true;
}
export const journeyPlans = state => state.journey ? state.plans.filter(p => p.journeyId === state.journey.id).sort((a,b) => a.day - b.day) : [];
export const nextJourneyPlan = state => journeyPlans(state).find(p => p.status === 'planned');
export function moveJourney(state, id, date) {
  const plan = journeyPlans(state).find(p => p.id === id && p.status === 'planned');
  if (!plan || !validDay(date) || date < today() || date <= plan.date) return false;
  const delta = Math.round((Date.parse(date+'T12:00:00Z') - Date.parse(plan.date+'T12:00:00Z')) / 86400000);
  for (const p of journeyPlans(state)) if (p.day >= plan.day && p.status === 'planned') p.date = shiftDate(p.date,delta);
  return true;
}
export function shoppingList(state, products) {
  const list = new Map();
  for (const p of journeyPlans(state).filter(p => p.status !== 'skipped')) {
    const r = starterRecipe(p.recipeId);
    if (r) list.set(r.shopping.id, r.shopping);
    else for (const id of p.pids) {
      const product = products.find(p => p.id === id);
      if (product) list.set(id, {id,name:product.name,amount:'Количество — по вашему рецепту',detail:'Вы добавили этот продукт в свой план.'});
    }
  }
  return [...list.values()].map(item => ({...item, status: state.journey?.shopping[item.id] || ''}));
}

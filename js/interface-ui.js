import { icon } from './icons.js';
import { escape as e, today } from './core.js';
import { ALG } from './data.js';
import { THEMES, PROFILE_PHOTO_LIMIT, validProfilePhoto, applyTheme } from './preferences.js';
import { repeatGroups, repeatPlan } from './interface-data.js';
import { guideForecast } from './guidance.js';
import { shiftDate, validDay } from './planner.js';

export function createInterfaceUI(ctx) {
  const {getState,products,btn,modal,close,save,toast,fmt}=ctx;
  let selectedDate=today(),photoBusy=false;
  const avatar=()=>getState().child.photo?`<img src="${e(getState().child.photo)}" alt="Фото профиля">`:`<span>${e(getState().child.avatar||'🍓')}</span>`;
  const row=(title,subtitle,action,id='',icon='')=>`<button class="menu-row" data-action="${action}" data-id="${e(id)}">${icon?`<span class="row-icon" aria-hidden="true">${icon}</span>`:''}<span><b>${e(title)}</b>${subtitle?`<small>${e(subtitle)}</small>`:''}</span><span class="row-chevron" aria-hidden="true">›</span></button>`;
  function profile() {
    const c=getState().child;
    modal('Профиль',`<h2>Малыш</h2><button class="menu-row profile-photo-row" data-action="profile-photo"><span class="child-avatar">${avatar()}</span><span><b>${e(c.name||'Малыш')}</b><small>Изменить фото</small></span><span class="row-chevron">›</span></button><form id="identity-form"><label for="child-name">Имя</label><input id="child-name" name="name" maxlength="40" value="${e(c.name)}" placeholder="Как зовут малыша"><label for="child-birth">Дата рождения</label><input id="child-birth" type="date" name="birth" value="${e(c.birth)}" max="${today()}"><div class="form-actions"><button class="button">Сохранить изменения</button></div></form><h2 class="section-space">Оформление</h2><div class="theme-options" aria-label="Цветовая тема">${Object.entries(THEMES).map(([key,t])=>`<button class="theme-option" data-action="theme-select" data-id="${key}" aria-pressed="${getState().settings.theme===key}"><i style="background:${t.swatch}"></i><b>${t.name}</b><span aria-hidden="true">${getState().settings.theme===key?'◉':'○'}</span></button>`).join('')}</div><p class="small muted">Цвет меняется сразу и сохраняется.</p>${row('Способ питания и ограничения','','feeding-settings')}`,{kind:'detail'});
  }
  function feeding() {
    const s=getState();
    modal('Питание и ограничения',`<form id="feeding-form"><label for="method">Как предлагаете еду</label><select id="method" name="method">${[['pieces','Самоприкорм: руками и ложкой'],['mixed','Пюре и кусочки'],['puree','Преимущественно пюре']].map(([k,v])=>`<option value="${k}" ${s.child.method===k?'selected':''}>${v}</option>`).join('')}</select><label class="check"><input name="ready" type="checkbox" ${s.settings.ready?'checked':''}>Мы проверили признаки готовности к прикорму</label><fieldset><legend>Исключить из идей</legend><p class="small muted">Ваши ограничения, а не диагностика аллергии.</p>${Object.entries(ALG).map(([k,v])=>`<label class="check"><input name="excluded" type="checkbox" value="${k}" ${s.settings.excluded.includes(k)?'checked':''}>${v.e} ${v.n}</label>`).join('')}</fieldset><div class="form-actions"><button class="button">Сохранить настройки</button></div></form>`);
  }
  function photo() {
    modal('Фото малыша',`<div class="profile-photo-preview child-avatar">${avatar()}</div><label class="button upload-photo">Загрузить фотографию<input id="child-photo" type="file" accept="image/jpeg,image/png,image/webp" ${photoBusy?'disabled':''}></label><p class="small muted">JPEG, PNG или WebP до 8 МБ. Фото сохраняется в вашем дневнике; в семейном дневнике его увидят участники.</p><h2 class="section-space">Или выберите символ</h2><div class="avatar-options">${['🍓','🥑','🌻','🐻','🍑','🫐'].map(x=>btn(x,'child-avatar',x,'avatar-option')).join('')}</div>${getState().child.photo?btn('Убрать фотографию','child-photo-remove','','text-button'):''}<p id="photo-state" class="small" role="status"></p>`);
  }
  function more() {
    return `<div class="more-page"><h1>Полезное</h1><div class="menu-list">${row('Профиль и оформление','Малыш, фото, цвет','profile','',''+e(getState().child.avatar||'🍓'))}${row('Материалы о прикорме','Библиотека и статьи','open-library','','♡')}${row('Напоминания','Через календарь','reminders','','◷')}${row('Мои данные','Копия, восстановление, синхронизация','my-data','','▤')}${row('Семейный дневник','Общий доступ','family','','♡')}${row('Отчёт для педиатра','Записи за выбранный период','report','','▦')}</div><a class="text-button" href="/">Сайт с Пипом</a><p class="small muted">Дневник наблюдений, не медицинская диагностика.</p></div>`;
  }
  function data() {modal('Мои данные',`<h2>Ваша история прикорма</h2><p>Копия содержит профиль, дневник и наблюдения. Храните её в надёжном месте.</p><div class="menu-list">${row('Скачать копию','Сохранить файл дневника','export')}${row('Восстановить копию','Выбрать ранее сохранённый файл','import')}${row('Синхронизировать','Облако доступно в Telegram','sync')}${row('Отметить знакомые продукты','Дополнить прежнюю историю','import-foods')}${row('Разнообразие','Ваши открытия по группам','progress')}</div>`);}
  const tabs=tab=>`<nav class="segmented" aria-label="Дневник и план"><a href="#diary" ${tab==='diary'?'aria-current="page"':''}>Записи</a><a href="#plan" ${tab==='plan'?'aria-current="page"':''}>План</a></nav>`;
  function plan() {
    const s=getState(),forecast=guideForecast(s,products()),plans=s.plans.filter(p=>p.date===selectedDate&&p.status!=='skipped'),idea=forecast.find(m=>m.date===selectedDate);
    return `<div class="diary-plan"><h1>Дневник</h1>${tabs('plan')}<div class="plan-date-bar">${Array.from({length:7},(_,i)=>shiftDate(today(),i)).map(d=>btn(new Date(d+'T12:00').getDate(),'select-plan-date',d,'chip '+(d===selectedDate?'active':''))).join('')}<label class="sr-only" for="selected-plan-date">Дата плана</label><input type="date" id="selected-plan-date" value="${selectedDate}" aria-label="Дата плана"></div><h2>${selectedDate===today()?'Сегодня':fmt(selectedDate)}</h2>${plans.map(ctx.planCard).join('')}${idea&&!plans.some(p=>p.id===idea.planId)?`<article class="plan-idea"><span class="eyebrow">ПРЕДЛОЖЕНИЕ ПИПА</span><h3>${e(idea.title)}</h3><p class="small muted">Предварительная идея: пересчитаем после записей в дневнике.</p><div class="form-actions">${btn('Подача',idea.recipeId?'guide-recipe':'product',idea.recipeId||idea.pids[0],'text-button')}${btn('Заменить','guide-change',selectedDate,'text-button')}</div></article>`:''}${!plans.length&&!idea?'<p class="empty-inline">На этот день пока ничего не запланировано.</p>':''}<div class="form-actions">${btn('＋ Добавить в план','plan-add-date',selectedDate)}</div>${row('Список покупок','На ближайшие 7 дней','guide-shopping','','▦')}${row('Весь маршрут','Знакомства, пауза и сохранённые планы','guide-route','','◌')}<details class="guide-details"><summary>Другие даты и пропущенные планы</summary>${s.plans.filter(p=>p.date!==selectedDate||p.status==='skipped').sort((a,b)=>a.date.localeCompare(b.date)).map(ctx.planCard).join('')||'<p>Других планов пока нет.</p>'}</details><p class="small muted">План не считается съеденной едой. После кормления отметьте результат.</p></div>`;
  }
  function planShortcut(nearest) {
    const day=nearest?.date===today()?'сегодня':nearest?.date===shiftDate(today(),1)?'завтра':nearest?fmt(nearest.date):'';
    return `<button class="next-plan" data-action="open-plan-date" data-id="${e(nearest?.date||today())}"><span class="next-plan-icon">${icon('calendar')}</span><span><strong>Ближайший план${day?' · '+e(day):''}</strong>${nearest?.time?`<small>${e(nearest.time)}</small>`:!nearest?'<small>Выбрать еду на следующие дни</small>':''}</span><span class="row-chevron" aria-hidden="true">›</span></button>`;
  }
  function repeats(compact=false) {
    const list=repeatGroups(getState(),products());
    const rows=list.map(g=>`<button class="allergen-row" data-action="repeat-group" data-id="${e(g.key)}"><span class="allergen-name"><span class="allergen-emoji" aria-hidden="true">${ALG[g.key]?.e||'↻'}</span><strong>${e(ALG[g.key]?.n||g.key)}</strong></span><span class="allergen-dots" aria-hidden="true"><i class="${g.count>0?'filled':''}"></i><i class="${g.count>1?'filled':''}"></i></span><span class="allergen-count"><b>${Math.min(g.count,2)}</b> из 2 дней</span></button>`).join('');
    const empty=`<div class="allergen-empty"><div class="allergen-empty-icons" aria-hidden="true"><span>🥚</span><span>🥛</span><span>🐟</span></div><strong>Знакомимся — и не забываем</strong><p>Запишите первую съеденную пробу аллергена. Здесь появятся <b>его повторы</b>.</p></div>`;
    return `${list.length?`<div class="allergen-list">${rows}</div>`:empty}${compact?'':'<p class="notice">Ритм плана — <strong>2 разных дня за 7 дней</strong>. Это подсказка для планирования, не медицинская норма. Счётчик группы не означает знакомство со всеми её продуктами.</p>'}`;
  }
  function repeatGroup(key) {
    const group=repeatGroups(getState(),products()).find(g=>g.key===key);if(!group)return;
    const existing=repeatPlan(getState(),products(),key);
    modal(ALG[key]?.n||key,`<span class="badge">${Math.min(group.count,2)} из 2 дней</span><p class="muted">За последние 7 дней</p><h2 class="section-space">Знакомые продукты</h2>${group.foods.map(p=>row(p.name,group.available.includes(p)?'Есть съеденная проба':'Есть ограничение или наблюдение','product',p.id,p.em)).join('')}<h2 class="section-space">Ближайший повтор</h2>${existing?row('Уже в плане',`${fmt(existing.date)}${existing.time?' · '+existing.time:''}`,'open-plan-date',existing.date):group.available.length?group.available.map(p=>row('Запланировать '+p.name,'Выбрать дату и время','repeat-food',key+':'+p.id,p.em)).join(''):'<p class="notice warning">Доступных продуктов для автоматической идеи нет. Повторную пробу после подозрительной реакции обсудите с врачом.</p>'}<h2 class="section-space">История</h2>${group.logs.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(l=>row(fmt(l.date),'Съеденная проба','log-detail',l.id)).join('')}<p class="small muted">Счётчик группы не означает переносимость каждого продукта в ней.</p>`);
  }
  return {avatar,row,profile,more,tabs,plan,repeats,planShortcut,
    actions:{'profile-photo':photo,'feeding-settings':feeding,'my-data':data,'open-library':()=>ctx.navigate('library'),
      'theme-select':key=>{if(!THEMES[key])return;const old=getState().settings.theme;getState().settings.theme=key;if(!save()){getState().settings.theme=old;return;}applyTheme(key);document.querySelectorAll('[data-action="theme-select"]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.id===key));b.querySelector('span').textContent=b.dataset.id===key?'◉':'○';});},
      'child-avatar':value=>{if(!['🍓','🥑','🌻','🐻','🍑','🫐'].includes(value))return;const previous={...getState().child};getState().child.avatar=value;getState().child.photo='';if(save())photo();else getState().child=previous;},
      'child-photo-remove':()=>{const old=getState().child.photo;getState().child.photo='';if(save())photo();else getState().child.photo=old;},
      'select-plan-date':date=>{if(validDay(date)){selectedDate=date;ctx.refresh();}},
      'open-plan-date':date=>{if(validDay(date))selectedDate=date;ctx.navigate('plan');},
      'plan-add-date':date=>ctx.planForm('',[],date),
      'guide-allergens':()=>modal('Повторы аллергенов',`<h2>Знакомимся — и не забываем</h2><p class="muted">За последние 7 дней</p>${repeats()}`),
      'repeat-group':repeatGroup,
      'repeat-food':value=>{const [key,id]=value.split(':');const p=repeatGroups(getState(),products()).find(g=>g.key===key)?.available.find(p=>p.id===id);if(!p)return;const existing=repeatPlan(getState(),products(),key);if(existing){selectedDate=existing.date;ctx.navigate('plan');return;}ctx.planForm('',[id],today(),null,key);},
    },
    submit(form,f){
      if(form.id==='identity-form'){
        const birth=String(f.get('birth')||'');if(birth&&(!validDay(birth)||birth>today())){toast('Проверьте дату рождения.');return true;}
        const old={...getState().child};getState().child={...old,name:String(f.get('name')||'').trim().slice(0,40),birth};
        if(save()){close();toast('Профиль сохранён');}else getState().child=old;return true;
      }
      if(form.id==='feeding-form'){
        const oldChild={...getState().child},oldSettings={...getState().settings};
        getState().child.method=String(f.get('method'));getState().settings.ready=f.has('ready');getState().settings.excluded=f.getAll('excluded');
        if(save()){close();toast('Настройки сохранены');}else{getState().child=oldChild;getState().settings=oldSettings;}return true;
      }
      return false;
    },
    async change(el){
      if(el.id==='selected-plan-date'){if(validDay(el.value))selectedDate=el.value;ctx.refresh();return true;}
      if(el.id!=='child-photo')return false;
      const file=el.files?.[0];if(!file)return true;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){toast('Выберите JPEG, PNG или WebP до 8 МБ.');el.value='';return true;}
      photoBusy=true;el.disabled=true;const message=document.querySelector('#photo-state');if(message)message.textContent='Готовим фото…';
      try{
        const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas'),ratio=Math.min(1,384/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
        const drawing=canvas.getContext('2d');drawing.fillStyle='#fff';drawing.fillRect(0,0,canvas.width,canvas.height);drawing.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
        const data=canvas.toDataURL('image/jpeg',.78);if(!validProfilePhoto(data)||data.length>PROFILE_PHOTO_LIMIT)throw Error('Photo too large');
        const old=getState().child.photo;getState().child.photo=data;
        if(save()){if(document.querySelector('#child-photo'))photo();toast('Фото сохранено');}else getState().child.photo=old;
      }catch{toast('Не удалось открыть фото. Попробуйте другое.');if(message)message.textContent='Фото не сохранено.';}
      finally{photoBusy=false;if(document.querySelector('#child-photo'))document.querySelector('#child-photo').disabled=false;}
      return true;
    },
  };
}

import { SERVING_GUIDES, selectServingStage } from "./serving.js";
import { PRODUCTS, CATS, ALG, SERVE } from "./data.js";
import {
  uuid,
  today,
  escape as e,
  ageMonths,
  blank,
  migrate,
  validBackup,
  logsFor,
  reacted,
  status,
  daysSince,
  allergens,
  blocked,
  suggestions,
  repeats,
  removeLog,
  resolveReaction,
} from "./core.js";
import { ARTICLES } from "./materials.js";
import { connectPlatform } from "./platform.js";
import { getNativeBridge } from "./native.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const platform = connectPlatform();
const tg = platform.telegram;
const account = tg?.initDataUnsafe?.user?.id
  ? String(tg.initDataUnsafe.user.id)
  : "local";
const KEY = `prikorm-v2:${account}`;
let state = blank(),
  revision = 0,
  dirty = false,
  syncing = false,
  conflict = null,
  saveTimer,
  toastTimer;
try {
  const saved = localStorage.getItem(KEY);
  if (saved) {
    const x = JSON.parse(saved);
    state = migrate(x.data);
    revision = x.revision || 0;
    dirty = !!x.dirty;
  } else {
    const old = localStorage.getItem("ftv1");
    if (old && !localStorage.getItem("prikorm-legacy-owner")) {
      state = migrate(JSON.parse(old));
      dirty = true;
    }
  }
} catch {
  setTimeout(
    () =>
      toast(
        "Не удалось прочитать данные. Можно восстановить резервную копию в профиле.",
      ),
    500,
  );
}
let knownOwner = null;
try {
  knownOwner = localStorage.getItem(KEY + ":owner");
} catch {}
let reportRange = null;
let route = "home",
  query = "",
  filter = "all",
  category = "all",
  diaryDate = today(),
  recipeQuery = "",
  recipeFilter = "all",
  recipePhoto = "",
  generation = 0;
const routes = [
  ["home", "⌂", "Сегодня"],
  ["diary", "▤", "Дневник"],
  ["catalog", "◉", "Продукты"],
  ["recipes", "♧", "Рецепты"],
  ["library", "♡", "Полезное"],
];
const reactions = {
  loved: "😍 Понравилось",
  calm: "🙂 Попробовал",
  meh: "😐 Знакомимся",
  refused: "🙅 Отказался",
};
const symptoms = {
  rash: "Сыпь / зуд",
  swell: "Отёк",
  gi: "Рвота / диарея",
  cough: "Кашель / хрипы",
  nose: "Насморк / глаза",
  import_reaction: "Ранее отмеченная реакция",
};
const labels = {
  new: "Ещё не пробовали",
  tried: "Уже пробовали",
  learning: "Знакомимся",
  reaction: "Было наблюдение",
};
const products = () =>
  PRODUCTS.concat(
    state.custom.map((p) => ({ ...p, cat: CATS[p.cat] ? p.cat : "veg" })),
  );
const product = (id) => products().find((p) => p.id === id);
const safePhoto = (src) =>
  typeof src === "string" &&
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src)
    ? src
    : "";
const fmt = (d) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
      })
    : "Дата не указана";
const btn = (text, action, id = "", cls = "button") =>
  `<button class="${cls}" data-action="${action}" data-id="${e(id)}" ${action === "edit-log" ? 'aria-label="Изменить запись"' : action === "repeat-log" ? 'aria-label="Повторить приём пищи"' : ""}>${text}</button>`;
function toast(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
}
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ data: state, revision, dirty }));
    const native = getNativeBridge();
    if (native) {
      syncText("Сохранение на телефоне…");
      native.save({ data: state, revision, dirty }).catch(() => {
        syncText("Не удалось сохранить файл дневника · сделайте копию");
      });
    }
    return true;
  } catch {
    toast(
      "Память устройства заполнена. Экспортируйте копию; последняя правка пока не сохранена.",
    );
    $("#sync-status").textContent = "Последняя правка не сохранена";
    return false;
  }
}
function save() {
  generation++;
  dirty = true;
  if (!persist()) return false;
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(sync, 900);
  return true;
}
function syncText(t) {
  $("#sync-status").textContent = t;
}
async function sync() {
  if (syncing) return;
  if (!tg?.initData) {
    const native = getNativeBridge();
    if (native) {
      try { await native.flush(); }
      catch { syncText("Не удалось сохранить файл дневника · сделайте копию"); return; }
    }
    syncText("Сохранено на этом устройстве");
    return;
  }
  syncing = true;
  const g = generation;
  try {
    syncText("Синхронизация…");
    const response = await fetch("/api/state", {
      headers: { "X-Telegram-Init-Data": tg.initData },
    });
    if (!response.ok)
      throw new Error(
        response.status === 503
          ? "Облако не настроено · данные на устройстве"
          : response.status === 401
            ? "Откройте приложение заново в Telegram"
            : "Нет связи с облаком · данные на устройстве",
      );
    const remote = await response.json();
    if (generation !== g) {
      syncing = false;
      return sync();
    }
    if (knownOwner && remote.owner !== knownOwner) {
      backup(state, "-before-family-switch");
      state = blank();
      dirty = false;
      revision = 0;
    }
    knownOwner = remote.owner;
    try {
      localStorage.setItem(KEY + ":owner", knownOwner);
    } catch {}
    if (generation !== g) {
      syncing = false;
      return sync();
    }
    if (dirty && remote.revision !== revision && remote.data) {
      conflict = remote;
      syncText("Есть другая версия · откройте синхронизацию");
      showConflict();
      return;
    }
    if (dirty) {
      const r = await fetch("/api/state", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Init-Data": tg.initData,
        },
        body: JSON.stringify({ data: state, revision: remote.revision }),
      });
      if (r.status === 409) {
        syncText("Конфликт версий · повторите синхронизацию");
        return;
      }
      if (!r.ok)
        throw new Error(
          r.status === 413
            ? "Облачный лимит 3 МБ · скачайте копию и уменьшите число фото"
            : "Облако не сохранило изменения · есть локальная копия",
        );
      const result = await r.json();
      revision = result.revision;
      if (g === generation) dirty = false;
      persist();
    } else if (remote.data) {
      state = migrate(remote.data);
      revision = remote.revision;
      persist();
      render();
      if (
        $("#dialog-label").textContent === "Добро пожаловать" &&
        $("#modal").open
      )
        close();
    } else {
      persist();
      render();
    }
    syncText(
      dirty
        ? "Есть изменения для отправки"
        : "Сохранено на устройстве и в облаке",
    );
  } catch (err) {
    syncText(err.message);
  } finally {
    syncing = false;
    if (g !== generation && dirty) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(sync, 1000);
    }
  }
}
function showConflict() {
  if ($("#modal").open) return;
  modal(
    "Две версии дневника",
    `<h2>Выберите актуальную копию</h2><p>Данные изменились на другом устройстве. Автоматически заменять ваши записи не будем.</p><div class="notice">Сначала сохраните обе копии. Локально: ${state.logs.length} записей. В облаке: ${conflict.data.logs?.length || 0}.</div><div class="stack">${btn("Скачать обе копии", "conflict-backup")}${btn("Оставить эту версию", "conflict-local", "", "button secondary")}${btn("Использовать облачную", "conflict-remote", "", "button ghost")}</div>`,
  );
}
function modal(title, html) {
  $("#dialog-label").textContent = title;
  $("#modal-body").innerHTML = html;
  const d = $("#modal");
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  platform.syncBackButton();
}
function close() {
  $("#modal").close();
}
function setTheme() {
  const themes = {
    berry: ["#aa3454", "#fbe8ed"],
    forest: ["#306c52", "#e5f1e9"],
    violet: ["#6952a3", "#efebfb"],
  };
  const t = themes[state.settings.theme] || themes.berry;
  document.documentElement.style.setProperty("--accent", t[0]);
  document.documentElement.style.setProperty("--accent-light", t[1]);
}
function render() {
  setTheme();
  $("#profile-button").textContent =
    `${state.child.avatar || "🍓"} ${state.child.name || "Мой профиль"}`;
  const nav = routes
    .map(
      ([id, icon, label]) =>
        `<a href="#${id}" class="nav-button ${route === id ? "active" : ""}" ${route === id ? 'aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</a>`,
    )
    .join("");
  $("#desktop-nav").innerHTML = nav;
  $("#mobile-nav").innerHTML = nav;
  (
    ({
      home: renderHome,
      diary: renderDiary,
      catalog: renderCatalog,
      recipes: renderRecipes,
      library: renderLibrary,
    })[route] || renderHome
  )();
}
function title(h, sub = "", action = "") {
  return `<div class="page-title"><div>${sub ? `<p class="date-caption">${sub}</p>` : ""}<h1>${h}</h1></div>${action}</div>`;
}
function empty(icon, title, text, action = "") {
  return `<div class="empty"><span class="empty-icon">${icon}</span><h3>${title}</h3><p>${text}</p>${action}</div>`;
}
function foodVisual(p, cls = "") {
  const img = cls ? SERVE[p.name]?.img : "";
  return `<div class="food-visual cat-${e(p.cat)} ${cls}" data-emoji="${e(p.em || "🥣")}">${img ? `<img src="${e(encodeURI(img))}" alt="${e(p.name)}" width="320" height="240" loading="lazy" decoding="async">` : ""}</div>`;
}
function foodCard(p) {
  const s = status(state, p.id);
  return `<button class="food-card" data-action="product" data-id="${e(p.id)}">${foodVisual(p)}<div class="food-info"><h3>${e(p.name)}</h3><span class="badge ${s === "reaction" ? "rose" : s === "new" ? "gray" : ""}">${labels[s]}</span></div></button>`;
}
function logHTML(l) {
  const names = l.pids
    .map((id) => product(id)?.name || "Продукт из прежнего каталога")
    .join(", ");
  return `<div class="log entry-log"><div class="log-icon">${e(product(l.pids[0])?.em || "🥣")}</div><div class="log-body"><b>${e(names)}</b><p>${e(l.time || "")}${l.author ? " · " + e(l.author) : ""} ${e(reactions[l.reaction] || "Отмечено")}${l.texture && l.texture !== "Не указана" ? " · " + e(l.texture) : ""}</p>${l.symptoms.length ? `<span class="badge rose">${e(l.symptoms.map((k) => symptoms[k] || k).join(", "))}</span>${l.symptomAt ? `<p>Заметили: ${e(l.symptomAt.replace("T", " "))}</p>` : ""}` : ""}${l.note ? `<p>${e(l.note)}</p>` : ""}</div><div class="log-actions">${btn("↻", "repeat-log", l.id, "icon-button")}${btn("✎", "edit-log", l.id, "icon-button")}</div></div>`;
}
function renderHome() {
  const ps = products(),
    count = ps.filter((p) => status(state, p.id) === "tried").length,
    logs = state.logs
      .filter((l) => l.date === today())
      .sort((a, b) => (b.time || "").localeCompare(a.time || "")),
    rep = repeats(state, ps).slice(0, 3),
    ideas = suggestions(state, ps).slice(0, 3),
    age = ageMonths(state.child.birth);
  $("#main").innerHTML =
    title(
      `Привет${state.child.name ? ", " + e(state.child.name) : ""}!`,
      new Date().toLocaleDateString("ru-RU", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
    ) +
    `
 <section class="hero"><div><span class="eyebrow">МАЛЕНЬКИЕ ОТКРЫТИЯ</span><h2>Большой мир<br>на маленькой тарелке</h2><p>Пробуем, наблюдаем, растём.<br>В вашем собственном темпе.</p>${btn("＋ Записать приём пищи", "add-log")}</div><img class="hero-art" src="assets/plate.svg" alt="Иллюстрация тарелки с овощами" width="400" height="320"></section>
 <div class="stats"><div class="stat"><div class="stat-icon">🥑</div><div><strong>${count}</strong><span>продуктов попробовали</span></div></div><div class="stat"><div class="stat-icon">🥄</div><div><strong>${logs.length}</strong><span>записей сегодня</span></div></div><div class="stat"><div class="stat-icon">🌱</div><div><strong>${age === null ? "—" : age}</strong><span>месяцев малышу</span></div></div></div>
 ${state.settings.reminder ? `<div class="notice">🔔 Ваше время для дневника: ${e(state.settings.reminder)}. ${btn("В календарь", "calendar", "", "text-button")}</div>` : ""}
 <div class="columns"><section><div class="section-title"><h2>Сегодня в дневнике</h2><a href="#diary" class="text-button">Весь дневник</a></div><div class="card">${logs.length ? logs.slice(0, 3).map(logHTML).join("") : empty("🥄", "Здесь будет ваш день", "Запишите знакомство с продуктом или обычный завтрак.", btn("Добавить запись", "add-log", "", "button secondary"))}</div></section><section><div class="section-title"><h2>Вспомнить знакомое</h2>${btn("Все", "repeats", "", "text-button")}</div><div class="card">${rep.length ? rep.map(({ p, days }) => `<div class="log"><div class="log-icon">${e(p.em)}</div><div class="log-body"><b>${e(p.name)}</b><p>${days === null ? "Последняя дата неизвестна" : `${days} дн. с последней записи`}</p></div>${btn("＋", "add-product-log", p.id, "icon-button")}</div>`).join("") : empty("🌿", "Всё в своём темпе", "Знакомые продукты появятся здесь. Это идеи, а не обязательное расписание.")}</div></section></div>
 <div class="section-title"><h2>Следующее открытие</h2><a href="#catalog" class="text-button">Каталог</a></div>${ideas.length ? `<p class="muted small" style="margin-bottom:16px">Ещё не пробовали · из менее представленных групп · без отмеченных ограничений. Варианты на выбор, а не план на один день.</p><div class="food-grid home-foods">${ideas.map(foodCard).join("")}</div>` : `<div class="card">${empty("🌱", "Подберём идеи под ваш этап", "Укажите дату рождения и готовность к прикорму в профиле. До этого доступен весь справочник.", btn("Настроить профиль", "profile", "", "button secondary"))}</div>`}
 <div class="section-title"><h2>Спокойнее, когда знаешь</h2><a href="#library" class="text-button">Все материалы</a></div><div class="article-grid">${ARTICLES.slice(0, 2).map(articleCard).join("")}</div>`;
}
function renderDiary() {
  const list = state.logs
    .filter((l) =>
      reportRange
        ? l.date && l.date >= reportRange.start && l.date <= reportRange.end
        : diaryDate === "all" || l.date === diaryDate,
    )
    .sort(
      (a, b) =>
        (b.date || "").localeCompare(a.date || "") ||
        (b.time || "").localeCompare(a.time || ""),
    );
  $("#main").innerHTML =
    title(
      reportRange ? "Отчёт для педиатра" : "Дневник",
      reportRange
        ? fmt(reportRange.start) + " — " + fmt(reportRange.end)
        : "Каждая запись — часть вашей истории",
      btn("＋ Записать", "add-log"),
    ) +
    `<div class="toolbar"><label class="sr-only" for="diary-date">Дата дневника</label><input id="diary-date" type="date" value="${diaryDate === "all" ? "" : diaryDate}" max="${today()}" style="max-width:210px">${btn("Вся история", "all-dates", "", "button ghost")}${btn("Отчёт / PDF", "report", "", "button ghost")}${reportRange ? btn("Печать / PDF", "print", "", "button ghost") + btn("CSV", "report-csv", "", "button ghost") : ""}</div><p class="print-only">${e(state.child.name)} · ${diaryDate === "all" ? "Вся история" : fmt(diaryDate)}. Записи родителей, не диагноз.</p><div class="card">${list.length ? list.map((l, i) => `${i === 0 || l.date !== list[i - 1].date ? `<h3 style="margin-top:20px">${fmt(l.date)}</h3>` : ""}${logHTML(l)}`).join("") : empty("📖", "Пока нет записей", "Выберите другую дату или добавьте первый приём пищи.")}</div>`;
}
function renderCatalog() {
  const list = products().filter(
    (p) =>
      (category === "all" || p.cat === category) &&
      p.name.toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru")) &&
      (filter === "all" ||
        (filter === "allergen"
          ? allergens(p).length
          : status(state, p.id) === filter)),
  );
  $("#main").innerHTML =
    title(
      "Мир вкусов",
      `${products().length} продуктов · знакомимся постепенно`,
      btn("＋ Свой", "custom"),
    ) +
    `<div class="toolbar"><label class="sr-only" for="search">Поиск продуктов</label><input class="search" id="search" type="search" placeholder="Найти продукт…" value="${e(query)}"><select id="category" aria-label="Категория" style="max-width:220px"><option value="all">Все категории</option>${Object.entries(
      CATS,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${category === k ? "selected" : ""}>${v.e} ${v.n}</option>`,
      )
      .join("")}</select></div><div class="chips">${[
      ["all", "Все"],
      ["new", "Не пробовали"],
      ["tried", "Пробовали"],
      ["allergen", "Аллергены"],
      ["reaction", "Наблюдения"],
    ]
      .map(([k, v]) =>
        btn(v, "filter", k, `chip ${filter === k ? "active" : ""}`),
      )
      .join(
        "",
      )}</div><div class="food-grid catalog-grid">${list.map(foodCard).join("")}</div>${!list.length ? empty("🔎", "Не нашлось", "Попробуйте другое название или добавьте свой продукт.") : ""}`;
}
function servingHTML(id, selectedId) {
  const guide = SERVING_GUIDES[id];
  const stage =
    guide.stages.find((s) => s.id === selectedId) ||
    selectServingStage(guide, ageMonths(state.child.birth));
  if (!stage) return `<section class="serving-guide" aria-label="Как подать продукт"><h3>Как подать</h3><div class="notice">Для возраста из профиля в этой карточке нет отдельного подтверждённого этапа. Ниже можно просмотреть доступные возрастные рекомендации.</div><div class="serving-tabs" role="group" aria-label="Возраст подачи">${guide.stages.map((s) => `<button class="chip" aria-pressed="false" data-action="serving-stage" data-id="${id}:${s.id}">${e(s.label)}</button>`).join("")}</div><p class="small muted">${e(guide.note)}</p></section>`;
  const columns = guide.imageColumns || guide.imagePanels;
  const rows = guide.imageRows || 1;
  const photo = guide.image && stage.recommendationStatus !== 'withheld' ? `<figure class="serving-photo" style="aspect-ratio:${guide.imageWidth / columns}/${guide.imageHeight / rows}"><img src="${e(guide.image)}" alt="${e(guide.productName)}: ${e(stage.title)}. Рядом рука взрослого для примерного масштаба." width="${guide.imageWidth}" height="${guide.imageHeight}" style="width:${columns * 100}%;height:${rows * 100}%;left:-${(stage.panel % columns) * 100}%;top:-${Math.floor(stage.panel / columns) * 100}%" decoding="async"></figure>` : '';
  return `<section class="serving-guide" aria-label="Как подать продукт"><div class="section-title"><h3>Как подать</h3><span class="badge lavender">Самоприкорм</span></div>
 <div class="serving-tabs" role="group" aria-label="Возраст подачи">${guide.stages.map((s) => `<button class="chip ${s.id === stage.id ? "active" : ""}" aria-pressed="${s.id === stage.id}" data-action="serving-stage" data-id="${id}:${s.id}">${e(s.label)}</button>`).join("")}</div>
 <div class="serving-stage ${photo ? '' : 'text-only'}">${photo}<div class="serving-copy"><h3>${e(stage.title)}</h3><p>${e(stage.summary)}</p></div></div>
 ${stage.points.length ? `<ul class="serving-points">${stage.points.map((t) => `<li>${e(t)}</li>`).join("")}</ul>` : ''}
 ${stage.warning ? `<div class="notice warning">${e(stage.warning)}</div>` : ''}
 <details class="serving-details"><summary>Подробнее о подаче</summary>${stage.details.map((t) => `<p>${e(t)}</p>`).join("")}</details>
 <p class="small muted serving-footnote">${e(guide.note)}</p></section>`;
}
function openProduct(id) {
  const p = product(id);
  if (!p) return;
  const s = SERVE[p.name],
    guide = SERVING_GUIDES[id],
    ls = logsFor(state, id),
    age = ageMonths(state.child.birth);
  const legacy = s
    ? `<div class="notice">Фото — иллюстрация продукта. Форму и мягкость подбирают по навыкам малыша. ${btn("Безопасная подача", "article", "texture", "text-button")}</div><details><summary>Подсказки по подаче из каталога</summary><p class="small muted">Возраст — ориентир. Индивидуальные рекомендации специалиста имеют приоритет.</p>${[
        ["Около 6 месяцев", s.s6],
        ["Около 9 месяцев", s.s9],
        ["От 12 месяцев", s.s12],
      ]
        .map(([h, t]) =>
          t ? `<h3 style="margin-top:16px">${h}</h3><p>${e(t)}</p>` : "",
        )
        .join(
          "",
        )}${s.sf ? `<div class="notice warning">${e(s.sf)}</div>` : ""}<a class="source" target="_blank" rel="noopener" href="https://www.nhs.uk/best-start-in-life/baby/weaning/safe-weaning/preparing-food-safely/">Правила безопасной подачи · NHS</a></details>`
    : "";
  modal(
    "Продукт",
    `${guide ? "" : foodVisual(p, "product-photo")}<div class="product-heading"><span class="eyebrow">${CATS[p.cat].n}</span><h2>${e(p.name)}</h2><div class="badges"><span class="badge">${labels[status(state, id)]}</span>${allergens(
      p,
    )
      .map((a) => `<span class="badge rose">${e(ALG[a]?.n || a)}</span>`)
      .join(
        "",
      )}</div></div>${blocked(state, p, products()) ? '<div class="notice urgent">Есть ограничение или наблюдение для этого продукта / группы. Обсудите дальнейшее введение с врачом.</div>' : ""}${p.restricted && (age === null || age < 12) ? '<div class="notice urgent">Мёд нельзя давать до 12 месяцев, в том числе в составе блюд.</div>' : ""}${guide ? `<div id="serving-content">${servingHTML(id)}</div>` : legacy}<div class="form-actions">${btn("＋ Записать", "add-product-log", id)}${reacted(state, id) ? btn("Снять отметку ограничения", "resolve", id, "button ghost") : ""}</div><div class="divider"></div><h3>История · ${ls.length}</h3>${ls.map((l) => `<p class="small muted">${fmt(l.date)}</p>${logHTML(l)}`).join("") || '<p class="muted">Первое знакомство ещё впереди.</p>'}`,
  );
}
function picker(selected = [], name = "foods") {
  return `<input type="search" id="picker-search" placeholder="Найти ингредиент…" aria-label="Поиск ингредиентов"><div class="pick-list" style="margin-top:10px">${products()
    .map(
      (p) =>
        `<label class="check pick-item" data-name="${e(p.name.toLowerCase())}"><input type="checkbox" name="${name}" value="${e(p.id)}" ${selected.includes(p.id) ? "checked" : ""}><span>${e(p.em)} ${e(p.name)}</span></label>`,
    )
    .join("")}</div>`;
}
function logForm(id = "", pids = []) {
  const old = state.logs.find((l) => l.id === id),
    l = old || {
      pids,
      date: today(),
      time: new Date().toTimeString().slice(0, 5),
      reaction: "calm",
      symptoms: [],
    };
  modal(
    old ? "Изменить запись" : "Приём пищи",
    `<h2>${old ? "Уточним детали" : "Что было на тарелке?"}</h2><form id="log-form" data-id="${e(id)}"><fieldset><legend>Продукты</legend>${picker(l.pids)}</fieldset><div class="form-grid"><div><label for="log-date">Дата</label><input required type="date" id="log-date" name="date" value="${l.date || today()}" max="${today()}"></div><div><label for="log-time">Время</label><input type="time" id="log-time" name="time" value="${e(l.time)}"></div></div><fieldset><legend>Как прошло знакомство?</legend><div class="inline-options">${Object.entries(
      reactions,
    )
      .map(
        ([k, v]) =>
          `<label><input type="radio" name="reaction" value="${k}" ${l.reaction === k ? "checked" : ""}><span>${v}</span></label>`,
      )
      .join(
        "",
      )}</div></fieldset><label for="texture">Текстура</label><select name="texture" id="texture">${["Не указана", "Пюре", "Размятая пища", "Мягкие кусочки", "Смешанная"].map((t) => `<option ${l.texture === t ? "selected" : ""}>${t}</option>`).join("")}</select><details style="margin-top:18px" ${l.symptoms.length ? "open" : ""}><summary>Наблюдения и симптомы</summary><p class="small muted">Это запись наблюдений, не подтверждение аллергии. При нескольких продуктах отметка временно относится ко всем ингредиентам.</p>${Object.entries(
      symptoms,
    )
      .filter(([k]) => k !== "import_reaction" || l.symptoms.includes(k))
      .map(
        ([k, v]) =>
          `<label class="check"><input type="checkbox" name="symptoms" value="${k}" ${l.symptoms.includes(k) ? "checked" : ""}>${v}</label>`,
      )
      .join(
        "",
      )}<label for="symptom-time">Когда заметили</label><input type="datetime-local" name="symptomAt" id="symptom-time" value="${e(l.symptomAt || "")}"><div class="notice urgent">При затруднении дыхания, отёке языка/горла, резкой вялости — 112 или 103. Не ждите сохранения записи.</div></details><label for="log-note">Заметка</label><textarea id="log-note" name="note" maxlength="2000" placeholder="Что запомнилось?">${e(l.note || "")}</textarea><div class="form-actions"><button class="button" type="submit">Сохранить запись</button>${old ? btn("Удалить", "delete-log", id, "button ghost") : ""}</div></form>`,
  );
}
function customForm() {
  modal(
    "Свой продукт",
    `<h2>Новое в вашей корзине</h2><form id="custom-form"><label for="custom-name">Название</label><input id="custom-name" name="name" required maxlength="80"><label for="custom-category">Категория</label><select id="custom-category" name="category">${Object.entries(
      CATS,
    )
      .map(([k, v]) => `<option value="${k}">${v.n}</option>`)
      .join(
        "",
      )}</select><fieldset><legend>Аллергены в составе</legend>${Object.entries(
      ALG,
    )
      .map(
        ([k, v]) =>
          `<label class="check"><input type="checkbox" name="allergens" value="${k}">${v.n}</label>`,
      )
      .join(
        "",
      )}</fieldset><button class="button">Добавить продукт</button></form>`,
  );
}
function articleCard(a) {
  return `<button class="article-card" data-action="article" data-id="${a.id}"><span class="art-symbol">${a.icon}</span><h3>${a.title}</h3><p>${a.subtitle}</p></button>`;
}
function renderLibrary() {
  $("#main").innerHTML =
    title("Полезно знать", "Небольшие материалы для спокойного старта") +
    `<div class="notice urgent"><b>Нужна срочная помощь?</b> При проблемах с дыханием — 112 или 103 в России. ${btn("Безопасность", "article", "safety", "text-button")}</div><div class="article-grid">${ARTICLES.map(articleCard).join("")}</div><div class="notice">Материалы опираются на NHS и CDC. Источники проверены 5 декабря 2026 года. Это общая информация; индивидуальную тактику определяет специалист.</div>${btn("Разнообразие и наблюдения", "progress", "", "button ghost")}`;
}
function article(id) {
  const a = ARTICLES.find((a) => a.id === id);
  if (!a) return;
  modal(
    "Библиотека",
    `<div class="article-text"><span style="font-size:48px">${a.icon}</span><h2>${a.title}</h2>${a.body.map((t) => `<p>${t}</p>`).join("")}<a class="source" href="${a.url}" target="_blank" rel="noopener">${a.source}</a><p class="small muted">Обновлено 05.12.2026 · общая информация</p></div>`,
  );
}
function recipeSuitable(r) {
  return !r.pids.some((id) => {
    const p = product(id);
    return (
      !p ||
      blocked(state, p, products()) ||
      (p.restricted && (ageMonths(state.child.birth) ?? 0) < 12)
    );
  });
}
function renderRecipes() {
  const list = state.recipes.filter(
    (r) =>
      r.name.toLowerCase().includes(recipeQuery.toLowerCase()) &&
      (recipeFilter !== "familiar" ||
        (r.pids.length &&
          r.pids.every((id) => status(state, id) === "tried"))) &&
      (recipeFilter !== "available" || recipeSuitable(r)),
  );
  $("#main").innerHTML =
    title(
      "Моя книга рецептов",
      "Любимые блюда вашей семьи",
      btn("＋ Рецепт", "new-recipe"),
    ) +
    `<div class="toolbar"><input id="recipe-search" type="search" value="${e(recipeQuery)}" placeholder="Найти рецепт…" aria-label="Поиск рецептов">${btn("Загрузить из файла", "import-recipe", "", "button ghost")}${btn("Скачать рецепты", "export-recipes", "", "button ghost")}</div><div class="chips">${[
      ["all", "Все мои"],
      ["familiar", "Из знакомых продуктов"],
      ["available", "Без отмеченных ограничений"],
    ]
      .map(([k, v]) =>
        btn(
          v,
          "recipe-filter",
          k,
          `chip ${recipeFilter === k ? "active" : ""}`,
        ),
      )
      .join(
        "",
      )}</div>${list.length ? `<div class="food-grid">${list.map((r) => `<button class="food-card recipe-card" data-action="recipe" data-id="${e(r.id)}">${safePhoto(r.photo) ? `<img class="recipe-image" src="${r.photo}" width="320" height="180" loading="lazy" alt="${e(r.name)}">` : '<div class="recipe-emoji">🥣</div>'}<h3>${e(r.name)}</h3><p>${r.minutes ? e(r.minutes) + " мин · " : ""}${r.pids.length} ингредиентов</p><div class="badges"><span class="badge ${recipeSuitable(r) ? "" : "rose"}">${recipeSuitable(r) ? "Семейный рецепт" : "Есть ограничение"}</span></div></button>`).join("")}</div>` : empty("🍲", "Ваша маленькая кулинарная книга", "Сохраните состав, шаги и фото. Из рецепта можно сразу создать запись в дневнике.", btn("Создать первый рецепт", "new-recipe"))}<div class="notice">Собственные рецепты не проходят медицинскую проверку. Учитывайте состав и подачу, подходящую ребёнку. Фото сохраняется в вашем дневнике.</div>`;
}
function recipeForm(id = "") {
  const r = state.recipes.find((r) => r.id === id) || {
    pids: [],
    name: "",
    steps: "",
    minutes: 20,
    amounts: "",
  };
  recipePhoto = safePhoto(r.photo);
  modal(
    id ? "Редактировать рецепт" : "Новый рецепт",
    `<h2>Сделано с любовью</h2><form id="recipe-form" data-id="${e(id)}"><label for="recipe-name">Название</label><input id="recipe-name" name="name" required maxlength="100" value="${e(r.name)}"><label for="recipe-photo">Фото блюда · JPEG, PNG или WebP, до 8 МБ</label><input type="file" id="recipe-photo" accept="image/jpeg,image/png,image/webp"><div id="photo-preview">${recipePhoto ? `<img class="recipe-image" src="${recipePhoto}" alt="Фото рецепта">` : ""}</div>${btn("Убрать фото", "remove-photo", "", "text-button")}<label for="minutes">Время приготовления, минут</label><input type="number" id="minutes" name="minutes" min="1" max="1440" value="${e(r.minutes || 20)}"><fieldset><legend>Ингредиенты из каталога</legend>${picker(r.pids)}</fieldset><p class="small muted">Не нашли ингредиент? Сначала добавьте его через «Продукты → Свой», затем вернитесь к рецепту.</p><label for="amounts">Количество ингредиентов</label><textarea id="amounts" name="amounts" maxlength="2000" placeholder="Кабачок — 100 г…">${e(r.amounts || "")}</textarea><label for="steps">Как приготовить и подать</label><textarea id="steps" name="steps" required maxlength="6000" placeholder="Опишите шаги, мягкость и форму подачи…">${e(r.steps)}</textarea><div class="form-actions"><button class="button" id="save-recipe">Сохранить рецепт</button></div></form>`,
  );
}
function openRecipe(id) {
  const r = state.recipes.find((r) => r.id === id);
  if (!r) return;
  modal(
    "Семейный рецепт",
    `${safePhoto(r.photo) ? `<img class="recipe-image" src="${r.photo}" alt="${e(r.name)}">` : '<div class="recipe-emoji">🥣</div>'}<h2>${e(r.name)}</h2><p class="muted">${e(r.minutes || "—")} минут · ваш рецепт</p>${!recipeSuitable(r) ? '<div class="notice urgent">Есть ингредиенты с отмеченными ограничениями или неподходящий по возрасту мёд. Проверьте состав.</div>' : ""}<div class="badges">${r.pids.map((id) => `<span class="badge">${e(product(id)?.name || "Неизвестный ингредиент")}</span>`).join("")}</div><h3 style="margin-top:24px">Ингредиенты</h3><p class="details">${e(r.amounts || "Количество не указано")}</p><h3 style="margin-top:24px">Готовим</h3><p class="details">${e(r.steps)}</p><div class="form-actions">${btn("Записать в дневник", "log-recipe", r.id)}${btn("Изменить", "edit-recipe", r.id, "button ghost")}${btn("Удалить", "delete-recipe", r.id, "button ghost")}</div>`,
  );
}
function profile(onboard = false) {
  const c = state.child;
  modal(
    onboard ? "Добро пожаловать" : "Профиль и настройки",
    `${onboard ? '<img class="onboard-art" src="assets/plate.svg" width="180" height="145" alt=""><span class="eyebrow">РАДЫ ЗНАКОМСТВУ</span>' : ""}<h2>${onboard ? "У каждого малыша свой вкус" : "Ваш маленький мир"}</h2><p class="muted">${onboard ? "Настроим дневник. Все поля можно изменить позже." : "Настройки помогают выбирать удобные идеи."}</p><form id="profile-form"><div class="form-grid"><div><label for="child-name">Имя или домашнее прозвище</label><input id="child-name" name="name" value="${e(c.name)}" maxlength="40" placeholder="Малыш"></div><div><label for="child-birth">Дата рождения</label><input type="date" id="child-birth" name="birth" value="${e(c.birth)}" max="${today()}"></div></div><label for="avatar">Символ профиля</label><select id="avatar" name="avatar">${["🍓", "🥑", "🌻", "🐻", "🍑", "🫐"].map((v) => `<option ${c.avatar === v ? "selected" : ""}>${v}</option>`).join("")}</select><label for="method">Как предлагаете еду?</label><select name="method" id="method">${[
      ["mixed", "Пюре и кусочки"],
      ["puree", "Преимущественно пюре"],
      ["pieces", "Мягкие кусочки"],
    ]
      .map(
        ([k, v]) =>
          `<option value="${k}" ${c.method === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select><label class="check"><input type="checkbox" name="ready" ${state.settings.ready ? "checked" : ""}><span>Мы начали прикорм и проверили признаки готовности</span></label><p class="small muted">Идеи появляются с 6 месяцев при отмеченной готовности. Индивидуальный план обсуждают со специалистом.</p><fieldset><legend>Исключить из идей</legend><p class="small muted">Ваши ограничения, а не диагностика аллергии.</p>${Object.entries(
      ALG,
    )
      .map(
        ([k, v]) =>
          `<label class="check"><input type="checkbox" name="excluded" value="${k}" ${state.settings.excluded.includes(k) ? "checked" : ""}>${v.e} ${v.n}</label>`,
      )
      .join(
        "",
      )}</fieldset><label for="theme">Цвет настроения</label><select id="theme" name="theme">${[
      ["berry", "🍓 Ягодный"],
      ["forest", "🌿 Лесной"],
      ["violet", "🫐 Черничный"],
    ]
      .map(
        ([k, v]) =>
          `<option value="${k}" ${state.settings.theme === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select><label for="reminder">Время для дневника (необязательно)</label><input type="time" id="reminder" name="reminder" value="${e(state.settings.reminder)}"><p class="small muted">Покажем время на главной. После сохранения можно добавить напоминание в календарь; бот сам сообщения не отправляет.</p><div class="form-actions"><button class="button">${onboard ? "Начать знакомства" : "Сохранить настройки"}</button></div></form>${!onboard ? `<div class="divider"></div><h3>Мои данные</h3><p class="small muted">Копия содержит имя, дневник и наблюдения. Храните её в надёжном месте.</p><div class="form-actions">${btn("Скачать копию", "export", "", "button ghost")}${btn("Восстановить копию", "import", "", "button ghost")}${btn("Уже пробовали", "import-foods", "", "button ghost")}${btn("Прогресс", "progress", "", "button ghost")}${btn("Семейный дневник", "family", "", "button ghost")}</div>` : ""}`,
  );
}
function progress() {
  const ps = products();
  modal(
    "Ваши открытия",
    `<h2>Разнообразие без гонки</h2><p class="muted">Нет обязательного количества продуктов к определённому возрасту.</p>${Object.entries(
      CATS,
    )
      .map(([k, c]) => {
        const all = ps.filter((p) => p.cat === k),
          done = all.filter((p) => status(state, p.id) === "tried").length;
        return `<div class="progress-row"><div class="progress-head"><b>${c.e} ${c.n}</b><span>${done} / ${all.length}</span></div><div class="progress-track"><i style="width:${(100 * done) / (all.length || 1)}%"></i></div></div>`;
      })
      .join(
        "",
      )}<div class="divider"></div><h3>Аллергены: история знакомства</h3><p class="small muted">Отметка группы не означает переносимость каждого продукта в ней.</p>${Object.entries(
      ALG,
    )
      .map(([k, a]) => {
        const group = ps.filter((p) => allergens(p).includes(k));
        const tried = group.filter((p) => status(state, p.id) === "tried");
        const bad = group.some((p) => reacted(state, p.id));
        return `<div class="log"><div class="log-icon">${a.e}</div><div class="log-body"><b>${a.n}</b><p>${bad ? "Есть наблюдение — обсудите с врачом" : tried.length ? tried.map((p) => e(p.name)).join(", ") : "Пока без записей"}</p></div></div>`;
      })
      .join("")}`,
  );
}
function importFoods() {
  modal(
    "Уже пробовали",
    `<h2>Начинаете не с нуля?</h2><p class="muted">Отметьте продукты, которые уже пробовали. Дата останется неизвестной. Симптомы добавляйте отдельной записью.</p><form id="foods-form">${picker()}<div class="form-actions"><button class="button">Добавить в историю</button></div></form>`,
  );
}
function download(name, data, type = "application/json") {
  const native = getNativeBridge();
  if (native) {
    native.shareFile(name, typeof data === "string" ? data : JSON.stringify(data, null, 2))
      .catch(() => toast("Не удалось открыть меню сохранения копии. Попробуйте ещё раз."));
    return;
  }
  const url = URL.createObjectURL(
    new Blob(
      [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
      { type },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function backup(data = state, suffix = "") {
  download(`prikorm-${today()}${suffix}.json`, data);
}
function calendar() {
  if (!state.settings.reminder) return toast("Укажите время в профиле.");
  const date = today().replaceAll("-", ""),
    time = state.settings.reminder.replace(":", "") + "00";
  download(
    "prikorm-reminder.ics",
    `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Prikorm//Diary//RU\r\nBEGIN:VEVENT\r\nUID:${uuid()}@prikorm\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z\r\nDTSTART:${date}T${time}\r\nRRULE:FREQ=DAILY\r\nSUMMARY:Дневник прикорма\r\nDESCRIPTION:Запишите маленькие открытия дня\r\nBEGIN:VALARM\r\nTRIGGER:PT0M\r\nACTION:DISPLAY\r\nDESCRIPTION:Дневник прикорма\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`,
    "text/calendar",
  );
  toast("Откройте файл в календаре и подтвердите напоминание.");
}
function confirmAction(title, text, action, id) {
  modal(
    title,
    `<h2>${title}</h2><p>${text}</p><div class="form-actions">${btn("Подтвердить", action, id)}${btn("Отмена", "close", "", "button ghost")}</div>`,
  );
}
document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  ev.preventDefault();
  const id = el.dataset.id,
    a = el.dataset.action;
  const handlers = {
    "serving-stage": () => {
      const [pid, stage] = id.split(":");
      const box = $("#serving-content");
      if (box && SERVING_GUIDES[pid]) {
        box.innerHTML = servingHTML(pid, stage);
        box
          .querySelector('[aria-pressed="true"]')
          ?.focus({ preventScroll: true });
      }
    },
    family,
    "family-invite": () => familyAction("invite"),
    "family-join": () => familyAction("join"),
    "family-revoke": () =>
      confirmAction(
        "Закрыть семейный доступ?",
        "Участники больше не смогут читать и менять этот дневник. Уже сохранённые ими копии остаются у них.",
        "family-confirm-revoke",
        "",
      ),
    "family-confirm-revoke": () => familyAction("revoke"),
    "family-leave": () => familyAction("leave"),
    close,
    profile: () => profile(),
    sync: () => (conflict ? showConflict() : sync()),
    "add-log": () => logForm(),
    "add-product-log": () => logForm("", [id]),
    "repeat-log": () => {
      const l = state.logs.find((l) => l.id === id);
      if (l) logForm("", l.pids);
    },
    "edit-log": () => logForm(id),
    product: () => openProduct(id),
    custom: customForm,
    article: () => article(id),
    filter: () => {
      filter = id;
      renderCatalog();
    },
    "all-dates": () => {
      reportRange = null;
      diaryDate = "all";
      renderDiary();
    },
    report: reportForm,
    print: () => window.print(),
    "report-csv": exportCSV,
    progress,
    "new-recipe": () => recipeForm(),
    "edit-recipe": () => recipeForm(id),
    recipe: () => openRecipe(id),
    "log-recipe": () => {
      const r = state.recipes.find((r) => r.id === id);
      if (r) logForm("", r.pids);
    },
    "recipe-filter": () => {
      recipeFilter = id;
      renderRecipes();
    },
    export: () => backup(),
    import: () => $("#backup-file").click(),
    "import-foods": importFoods,
    "import-recipe": () => $("#recipe-file").click(),
    "export-recipes": () =>
      download(`prikorm-recipes-${today()}.json`, {
        type: "prikorm-recipes",
        version: 1,
        recipes: state.recipes,
        custom: state.custom,
      }),
    calendar,
    "remove-photo": () => {
      recipePhoto = "";
      $("#photo-preview").innerHTML = "";
      $("#recipe-photo").value = "";
    },
    "delete-log": () =>
      confirmAction(
        "Удалить запись?",
        "Запись исчезнет из дневника. Перед удалением можно скачать резервную копию в профиле.",
        "confirm-delete-log",
        id,
      ),
    "confirm-delete-log": () => {
      state = removeLog(state, id);
      if (save()) {
        close();
        toast("Запись удалена");
      }
    },
    "delete-recipe": () =>
      confirmAction(
        "Удалить рецепт?",
        "Записи о приёмах пищи останутся в дневнике.",
        "confirm-delete-recipe",
        id,
      ),
    "confirm-delete-recipe": () => {
      state.recipes = state.recipes.filter((r) => r.id !== id);
      if (save()) {
        close();
        toast("Рецепт удалён");
      }
    },
    resolve: () =>
      confirmAction(
        "Снять ограничение?",
        "История симптомов сохранится. Снимайте отметку после уточнения наблюдения или обсуждения с врачом. Это не подтверждает безопасность продукта.",
        "confirm-resolve",
        id,
      ),
    "confirm-resolve": () => {
      state = resolveReaction(state, id);
      if (save()) openProduct(id);
    },
    repeats: () =>
      modal(
        "Знакомые вкусы",
        `<h2>Можно вспомнить</h2><p class="muted">Подсказки по давности записей, не медицинский график. Неизвестная дата не означает, что продукт давно не давали.</p><div class="food-grid" style="margin-top:20px">${repeats(
          state,
          products(),
        )
          .map(({ p }) => foodCard(p))
          .join("")}</div>`,
      ),
    "conflict-backup": () => {
      backup(state, "-local");
      backup(conflict.data, "-cloud");
    },
    "conflict-local": () => {
      revision = conflict.revision;
      conflict = null;
      dirty = true;
      persist();
      close();
      sync();
    },
    "conflict-remote": () => {
      backup(state, "-before-cloud");
      state = migrate(conflict.data);
      revision = conflict.revision;
      conflict = null;
      dirty = false;
      persist();
      close();
      render();
      syncText("Облачная копия загружена");
    },
  };
  try {
    await handlers[a]?.();
  } catch (err) {
    toast("Не получилось выполнить действие. Данные не отправлены.");
    console.error(err);
  }
});
document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const form = ev.target,
    f = new FormData(form);
  const get = (k) => String(f.get(k) || "").trim();
  if (form.id === "report-form") {
    if (get("start") > get("end"))
      return toast("Начало периода должно быть раньше окончания.");
    reportRange = { start: get("start"), end: get("end") };
    route = "diary";
    location.hash = "diary";
    close();
    render();
  }
  if (form.id === "profile-form") {
    const birth = get("birth");
    if (birth && birth > today())
      return toast("Дата рождения не может быть в будущем.");
    state.child = {
      name: get("name"),
      birth,
      avatar: get("avatar"),
      method: get("method"),
    };
    state.settings = {
      theme: get("theme"),
      excluded: f.getAll("excluded"),
      reminder: get("reminder"),
      ready: f.has("ready"),
    };
    state.onboarded = true;
    if (save()) {
      close();
      toast("Настроили под вас");
    }
  }
  if (form.id === "log-form") {
    const pids = f.getAll("foods");
    if (!pids.length) return toast("Выберите хотя бы один продукт.");
    if (!get("date") || get("date") > today())
      return toast("Выберите дату не позже сегодняшней.");
    const id = form.dataset.id || uuid(),
      sym = f.getAll("symptoms");
    const row = {
      id,
      author: tg?.initDataUnsafe?.user?.first_name || "Родитель",
      pids,
      date: get("date"),
      time: get("time"),
      reaction: get("reaction") || "calm",
      texture: get("texture"),
      symptoms: sym,
      symptomAt: get("symptomAt"),
      note: get("note"),
    };
    const idx = state.logs.findIndex((l) => l.id === id);
    if (idx < 0) state.logs.push(row);
    else state.logs[idx] = row;
    if (sym.length)
      state.resolved = state.resolved.filter((id) => !pids.includes(id));
    if (save()) {
      close();
      toast("Запись сохранена");
    }
  }
  if (form.id === "custom-form") {
    const name = get("name");
    if (products().some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return toast("Такой продукт уже есть в каталоге.");
    state.custom.push({
      id: uuid(),
      name,
      cat: get("category"),
      allergens: f.getAll("allergens"),
      em: CATS[get("category")].e,
      custom: true,
    });
    if (save()) {
      close();
      toast("Продукт добавлен");
    }
  }
  if (form.id === "recipe-form") {
    const pids = f.getAll("foods");
    if (!pids.length) return toast("Укажите ингредиенты из каталога.");
    const r = {
      id: form.dataset.id || uuid(),
      name: get("name"),
      pids,
      minutes: Number(get("minutes")) || 20,
      steps: get("steps"),
      amounts: get("amounts"),
      photo: recipePhoto,
    };
    const idx = state.recipes.findIndex((x) => x.id === r.id);
    if (idx < 0) state.recipes.push(r);
    else state.recipes[idx] = r;
    if (save()) {
      close();
      toast("Рецепт в вашей книге");
    }
  }
  if (form.id === "foods-form") {
    for (const id of f.getAll("foods"))
      if (!logsFor(state, id).length)
        state.logs.push({
          id: uuid(),
          pids: [id],
          date: null,
          time: "",
          reaction: "calm",
          symptoms: [],
          note: "Отмечено при переносе",
        });
    if (save()) {
      close();
      toast("История дополнена");
    }
  }
});
function rerenderInput(id, fn) {
  const input = $("#" + id),
    pos = input.selectionStart;
  fn();
  const next = $("#" + id);
  next.focus();
  if (pos !== null)
    try {
      next.setSelectionRange(pos, pos);
    } catch {}
}
document.addEventListener("input", (ev) => {
  if (ev.target.id === "search") {
    query = ev.target.value;
    rerenderInput("search", renderCatalog);
  }
  if (ev.target.id === "recipe-search") {
    recipeQuery = ev.target.value;
    rerenderInput("recipe-search", renderRecipes);
  }
  if (ev.target.id === "picker-search") {
    const q = ev.target.value.toLowerCase();
    $$(".pick-item").forEach(
      (el) => (el.hidden = !el.dataset.name.includes(q)),
    );
  }
});
document.addEventListener("change", async (ev) => {
  const el = ev.target;
  if (el.id === "category") {
    category = el.value;
    renderCatalog();
  }
  if (el.id === "diary-date") {
    reportRange = null;
    diaryDate = el.value || today();
    renderDiary();
  }
  if (el.id === "recipe-photo" && el.files[0]) {
    const file = el.files[0];
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      el.value = "";
      return toast("Выберите JPEG, PNG или WebP до 8 МБ.");
    }
    $("#save-recipe").disabled = true;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        ratio = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * ratio);
      canvas.height = Math.round(bitmap.height * ratio);
      canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      recipePhoto = canvas.toDataURL("image/jpeg", 0.72);
      $("#photo-preview").innerHTML =
        `<img class="recipe-image" src="${recipePhoto}" alt="Фото блюда">`;
    } catch {
      toast("Не удалось открыть фото. Попробуйте другое.");
    } finally {
      if ($("#save-recipe")) $("#save-recipe").disabled = false;
    }
  }
  if (el.id === "backup-file" && el.files[0]) {
    try {
      if (el.files[0].size > 15e6) throw Error();
      const x = JSON.parse(await el.files[0].text());
      if (!validBackup(x)) throw Error();
      backup(state, "-before-restore");
      state = migrate(x);
      if (save()) {
        close();
        toast("Копия восстановлена. Прежняя версия скачана.");
      }
    } catch {
      toast(
        "Не удалось восстановить: нужен файл копии этого приложения до 15 МБ.",
      );
    } finally {
      el.value = "";
    }
  }
  if (el.id === "recipe-file" && el.files[0]) {
    try {
      if (el.files[0].size > 10e6) throw Error();
      const x = JSON.parse(await el.files[0].text());
      if (
        x.type !== "prikorm-recipes" ||
        x.version !== 1 ||
        !Array.isArray(x.recipes) ||
        x.recipes.length > 300
      )
        throw Error();
      const custom = Array.isArray(x.custom) ? x.custom : [];
      if (
        !custom.every(
          (p) =>
            typeof p.id === "string" &&
            typeof p.name === "string" &&
            CATS[p.cat],
        )
      )
        throw Error();
      const known = new Set([...products(), ...custom].map((p) => p.id));
      if (
        !x.recipes.every(
          (r) =>
            typeof r.name === "string" &&
            r.name.length <= 100 &&
            typeof r.steps === "string" &&
            r.steps.length <= 6000 &&
            Array.isArray(r.pids) &&
            r.pids.every((id) => known.has(id)),
        )
      )
        throw Error();
      for (const p of custom) if (!product(p.id)) state.custom.push(p);
      for (const r of x.recipes)
        state.recipes.push({ ...r, id: uuid(), photo: safePhoto(r.photo) });
      if (save()) toast("Рецепты добавлены в книгу");
    } catch {
      toast("Нужен файл «Скачать рецепты» из этого приложения, до 10 МБ.");
    } finally {
      el.value = "";
    }
  }
});
document.addEventListener(
  "error",
  (ev) => {
    if (ev.target instanceof HTMLImageElement) {
      ev.target.classList.add("failed");
      const figure = ev.target.closest('.serving-photo');
      if (figure && !figure.querySelector('figcaption')) {
        const caption = document.createElement('figcaption');
        caption.textContent = 'Фото не загрузилось. Используйте описание подачи.';
        figure.append(caption);
      }
    }
  },
  true,
);
window.addEventListener("hashchange", () => {
  route = routes.some((r) => r[0] === location.hash.slice(1))
    ? location.hash.slice(1)
    : "home";
  render();
  window.scrollTo(0, 0);
});
window.addEventListener("online", sync);
route = routes.some((r) => r[0] === location.hash.slice(1))
  ? location.hash.slice(1)
  : "home";
render();
if (dirty && persist()) {
  try {
    if (!localStorage.getItem("prikorm-legacy-owner"))
      localStorage.setItem("prikorm-legacy-owner", account);
  } catch {}
}
if (!state.onboarded) profile(true);
sync();

async function family() {
  modal(
    "Семейный дневник",
    "<h2>Одна история для всей семьи</h2><p>Проверяем подключение…</p>",
  );
  if (!tg?.initData) {
    $("#modal-body").innerHTML =
      "<h2>Дневник для двоих</h2><p>Семейный доступ работает внутри Telegram после настройки защищённого облака. Здесь доступны локальный дневник и резервные копии.</p>";
    return;
  }
  try {
    const r = await fetch("/api/family", {
      headers: { "X-Telegram-Init-Data": tg.initData },
    });
    if (!r.ok) throw Error();
    const x = await r.json();
    $("#modal-body").innerHTML =
      `<h2>Одна история для всей семьи</h2><p>Участники смогут читать и изменять профиль, рецепты и все записи, включая наблюдения о здоровье. Передавайте код только доверенному человеку.</p><div class="notice">${x.isOwner ? "Вы владелец. Участников: " + x.members.length : "Вы участник общего дневника."}</div>${x.isOwner ? btn("Создать приглашение на час", "family-invite") + btn("Закрыть весь доступ", "family-revoke", "", "button ghost") : btn("Вернуться к личному дневнику", "family-leave", "", "button ghost")}<div class="divider"></div><label for="family-code">Код приглашения</label><input id="family-code" autocomplete="off" maxlength="48"><p class="small muted">При подключении скачаем копию текущего дневника. Его записи не будут автоматически добавлены в семейный.</p><div class="form-actions">${btn("Подключиться к семье", "family-join")}</div>`;
  } catch {
    $("#modal-body").innerHTML =
      "<h2>Облако пока недоступно</h2><p>Локальные записи сохраняются. Для семейного дневника нужна серверная настройка из инструкции к приложению.</p>";
  }
}
async function familyAction(action) {
  const code = $("#family-code")?.value.trim();
  if (action === "join" && !/^[a-f0-9]{48}$/.test(code || ""))
    return toast("Проверьте код приглашения.");
  if (syncing) return toast("Дождитесь окончания синхронизации.");
  try {
    const r = await fetch("/api/family", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": tg.initData,
      },
      body: JSON.stringify({ action, code }),
    });
    if (!r.ok) throw Error();
    const x = await r.json();
    if (action === "invite") {
      modal(
        "Приглашение",
        `<h2>Код для близкого человека</h2><p>Одно использование, действует 1 час. Получатель получит доступ ко всем записям. Новое приглашение заменяет предыдущее.</p><label for="invite-code">Скопируйте код</label><input id="invite-code" readonly value="${e(x.code)}">`,
      );
      return;
    }
    if (action === "join" || action === "leave") {
      backup(state, "-before-family");
      state = blank();
      dirty = false;
      revision = 0;
      knownOwner = null;
      try {
        localStorage.removeItem(KEY + ":owner");
      } catch {}
      persist();
      close();
      render();
      await sync();
    } else await family();
    toast("Семейный доступ обновлён");
  } catch {
    toast(
      "Не удалось изменить доступ. Проверьте подключение и срок действия кода.",
    );
  }
}

function reportForm() {
  modal(
    "Отчёт",
    `<h2>История для обсуждения с врачом</h2><form id="report-form"><div class="form-grid"><div><label for="report-start">С</label><input id="report-start" name="start" type="date" required value="${today().slice(0, 8)}01" max="${today()}"></div><div><label for="report-end">По</label><input id="report-end" name="end" type="date" required value="${today()}" max="${today()}"></div></div><p class="small muted">В отчёт войдут продукты, текстуры, симптомы и заметки. Записи без известной даты доступны во всей истории.</p><div class="form-actions"><button class="button">Подготовить отчёт</button></div></form>`,
  );
}
function exportCSV() {
  const rows = [
    [
      "Дата",
      "Время",
      "Продукты",
      "Как прошло",
      "Симптомы",
      "Когда заметили",
      "Заметка",
    ],
  ];
  for (const l of state.logs.filter(
    (l) =>
      !reportRange ||
      (l.date && l.date >= reportRange.start && l.date <= reportRange.end),
  ))
    rows.push([
      l.date,
      l.time,
      l.pids.map((id) => product(id)?.name || id).join(", "),
      reactions[l.reaction],
      l.symptoms.map((k) => symptoms[k] || k).join(", "),
      l.symptomAt,
      l.note,
    ]);
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  download(
    `prikorm-report-${today()}.csv`,
    "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n"),
    "text/csv;charset=utf-8",
  );
}

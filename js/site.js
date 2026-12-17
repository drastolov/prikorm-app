// Public pages never read or write diary data.
import {APP_PATH} from './release.js';
import {applyTheme} from './preferences.js';
try {applyTheme(localStorage.getItem('prikorm-site-theme'));}catch{}
function routeExistingLinks() {
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;
  const oldRoute = /^#(?:home|diary|plan|catalog|recipes|library|more)(?:$|[?&])/.test(location.hash);
  const telegram = /(?:^|[?#&])tgWebAppData=/.test(location.hash + location.search) || !!window.Telegram?.WebApp?.initData;
  if (oldRoute || telegram) location.replace(APP_PATH + (location.search?'&'+location.search.slice(1):'') + location.hash);
}
routeExistingLinks();
window.addEventListener('DOMContentLoaded', routeExistingLinks);
window.addEventListener('hashchange', routeExistingLinks);

const cards = [...document.querySelectorAll('[data-article]')];
const input = document.querySelector('#article-search');
if (input) {
  document.querySelector('[data-controls]').hidden = false;
  let category = 'all';
  const normalize = value => value.toLocaleLowerCase('ru').replace(/ё/g,'е').trim();
  function filter() {
    const words = normalize(input.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const card of cards) {
      const matches = (category==='all' || card.dataset.category===category) && words.every(w=>normalize(card.dataset.search).includes(w));
      card.hidden = !matches;
      count += Number(matches);
    }
    document.querySelector('#article-count').textContent = `Найдено материалов: ${count}`;
    document.querySelector('#article-empty').hidden = count !== 0;
    document.querySelectorAll('[data-category-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.categoryFilter===category)));
  }
  input.addEventListener('input',filter);
  document.querySelectorAll('[data-category-filter]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.categoryFilter;filter();}));
  document.querySelector('#reset-search').addEventListener('click',()=>{input.value='';category='all';filter();input.focus();});
}
const share = document.querySelector('[data-copy-link]');
if (share) {
  share.hidden = false;
  share.addEventListener('click',async()=>{
    const status = document.querySelector('.copy-status');
    try { await navigator.clipboard.writeText(document.querySelector('link[rel=canonical]').href); status.textContent='Ссылка скопирована'; }
    catch { status.textContent='Не удалось скопировать. Ссылку можно взять из адресной строки.'; }
  });
}

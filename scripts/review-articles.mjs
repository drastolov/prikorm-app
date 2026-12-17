import { readFile,writeFile,readdir,mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateArticle,contentHash,CATEGORIES } from '../server/articles.js';
import { articleBody,sourceList,esc } from '../server/site-pages.js';
const root=fileURLToPath(new URL('../',import.meta.url));
export async function renderReview(base=root) {
  const dir=path.join(base,'editorial/drafts');await mkdir(dir,{recursive:true});
  const files=(await readdir(dir)).filter(f=>f.endsWith('.json')).sort();
  const drafts=[];
  for(const f of files) {const a=JSON.parse(await readFile(path.join(dir,f),'utf8'));validateArticle(a);if(a.status!=='published')drafts.push(a);}
  const css=await readFile(path.join(root,'site.css'),'utf8');
  const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Редакция Пипа — черновики на проверке</title><style>${css}</style></head><body><main class="section-wrap review-page"><p class="eyebrow">ТОЛЬКО ДЛЯ ВАШЕЙ ПРОВЕРКИ</p><h1 class="review-title">Редакция Пипа</h1><div class="review-banner"><strong>Черновики не опубликованы</strong><p>Прочитайте материал и источники. Внизу можно скопировать запрос на правки или решение для этого чата. Кнопки не публикуют статью.</p></div><nav class="review-index" aria-label="Черновики">${drafts.map(a=>`<a href="#${esc(a.slug)}">${esc(a.title)}</a>`).join('')||'<p>Новых черновиков пока нет.</p>'}</nav>${drafts.map(a=>`<article class="review-item" id="${esc(a.slug)}"><p class="eyebrow">${esc(CATEGORIES[a.category])} · ЧЕРНОВИК</p><h1>${esc(a.title)}</h1><p class="article-lead">${esc(a.summary)}</p><div class="prose">${articleBody(a)}${sourceList(a)}</div><div class="review-notes"><strong>Перед публикацией</strong><ul>${(a.review?.checklist||['Проверить текст и ссылки на источники.']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p><b>Медицинская рецензия:</b> не проводилась.</p>${a.review?.openQuestions?.length?`<p><b>Открытые вопросы:</b></p><ul>${a.review.openQuestions.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${a.review?.evidence?.length?`<details><summary>Что подтверждает каждый источник</summary><ul>${a.review.evidence.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</div><div class="review-tools" data-slug="${esc(a.slug)}" data-hash="${contentHash(a)}" data-title="${esc(a.title)}"><label for="notes-${esc(a.slug)}">Ваши замечания</label><textarea id="notes-${esc(a.slug)}" placeholder="Что изменить или уточнить перед публикацией?"></textarea><div class="review-actions"><button class="button secondary" type="button" data-decision="changes">Скопировать запрос на правки</button><button class="button" type="button" data-decision="approve" ${a.review?.openQuestions?.length?'disabled title="Сначала нужно закрыть открытые вопросы"':''}>Скопировать решение: публикуем</button></div><p class="review-result" role="status"></p><pre hidden></pre></div></article>`).join('')}</main><script>
  document.querySelectorAll('[data-decision]').forEach(button=>button.addEventListener('click',async()=>{
    const box=button.closest('.review-tools'),notes=box.querySelector('textarea').value.trim();
    if(button.dataset.decision==='changes'&&!notes){box.querySelector('.review-result').textContent='Напишите, что изменить, — замечания попадут в запрос.';box.querySelector('textarea').focus();return;}
    if(button.dataset.decision==='approve'&&notes){box.querySelector('.review-result').textContent='Есть замечания: сначала отправьте запрос на правки. Одобрение относится к тексту без дополнительных изменений.';return;}
    const message=(button.dataset.decision==='approve'?'Я проверил статью «'+box.dataset.title+'» и разрешаю опубликовать эту версию.':'Доработай статью «'+box.dataset.title+'». Пока не публикуй. '+notes)+'\\nСтатья: '+box.dataset.slug+'\\nВерсия: '+box.dataset.hash;
    const pre=box.querySelector('pre');pre.textContent=message;pre.hidden=false;
    try{await navigator.clipboard.writeText(message);box.querySelector('.review-result').textContent='Скопировано. Вставьте сообщение в чат с агентом.';}catch{box.querySelector('.review-result').textContent='Скопируйте текст ниже и отправьте в чат с агентом.';}
  }));</script></body></html>`;
  const out=path.join(base,'editorial/review');await mkdir(out,{recursive:true});
  await writeFile(path.join(out,'index.html'),html);
  for(const a of drafts){const md=`# ${a.title}\n\n**Черновик — не опубликован. Медицинская рецензия не проводилась.**\n\n${a.summary}\n\n`+a.sections.map(s=>(s.heading?'## '+s.heading+'\n\n':'')+s.paragraphs.join('\n\n')+'\n\n'+s.sources.map(id=>{const x=a.sources.find(x=>x.id===id);return `[${x.title}](${x.url})`;}).join(' · ')).join('\n\n')+(a.pip?'\n\nПип: '+a.pip:'')+'\n\n## Перед публикацией\n\n'+(a.review?.checklist||[]).map(x=>'- '+x).join('\n')+'\n\nВерсия: '+contentHash(a)+'\n';await writeFile(path.join(out,a.slug+'.md'),md);}
  return {drafts:drafts.length,path:path.join(out,'index.html')};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(await renderReview());

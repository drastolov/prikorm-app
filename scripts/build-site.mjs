import { readFile, writeFile, mkdir, readdir, copyFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicArticles } from '../server/articles.js';
import { homePage, articlesPage, articlePage, aboutPage, layout, ORIGIN, esc } from '../server/site-pages.js';
export const root = fileURLToPath(new URL('../',import.meta.url));
export async function readPublished(base=root) {
  let files=[];
  try { files=await readdir(path.join(base,'content/articles/published')); } catch(e) { if(e.code!=='ENOENT') throw e; }
  const articles=[];
  for(const file of files.sort().filter(f=>f.endsWith('.json'))) articles.push(JSON.parse(await readFile(path.join(base,'content/articles/published',file),'utf8')));
  return publicArticles(articles);
}
export async function buildSite(out=path.join(root,'dist')) {
  const articles=await readPublished();
  // Recreate the deployment directory from an allowlist; private drafts never enter it.
  await rm(out,{recursive:true,force:true});
  await mkdir(path.join(out,'articles'),{recursive:true});
  for(const file of ['styles.css','ui.css','site.css']) await copyFile(path.join(root,file),path.join(out,file));
  await copyFile(path.join(root,'index.html'),path.join(out,'app.html'));
  await mkdir(path.join(out,'js'),{recursive:true});
  const modules=(await readdir(path.join(root,'js'))).filter(f=>f.endsWith('.js'));
  for(const f of modules) await copyFile(path.join(root,'js',f),path.join(out,'js',f));
  // Only assets referenced by the shipped app/modules/site are copied, not editorial source material.
  const sources=['index.html','styles.css','ui.css','site.css','server/site-pages.js',...modules.map(f=>'js/'+f)];
  const assets=new Set();
  for(const f of sources) for(const m of (await readFile(path.join(root,f),'utf8')).matchAll(/assets\/[\w./-]+\.(?:png|webp|jpg|jpeg|svg|woff2?)/g)) assets.add(m[0]);
  for(const asset of assets) {await mkdir(path.dirname(path.join(out,asset)),{recursive:true});await copyFile(path.join(root,asset),path.join(out,asset));}
  await writeFile(path.join(out,'index.html'),homePage(articles));
  await writeFile(path.join(out,'articles.html'),articlesPage(articles));
  await writeFile(path.join(out,'articles/index.html'),articlesPage(articles));
  await writeFile(path.join(out,'about.html'),aboutPage());
  await writeFile(path.join(out,'articles/index.json'),JSON.stringify(articles.map(a=>({slug:a.slug,title:a.title,summary:a.summary,icon:a.icon,category:a.category}))));
  for(const a of articles) await writeFile(path.join(out,'articles',a.slug+'.html'),articlePage(a,articles));
  await writeFile(path.join(out,'404.html'),layout({title:'Страница не найдена',description:'Вернитесь к дневнику или статьям о прикорме.',robots:'noindex',body:'<section class="section-wrap about-page"><p class="eyebrow">ПИП НЕМНОГО ЗАБЛУДИЛСЯ</p><h1>Здесь пока пусто</h1><p class="article-lead">Пойдём туда, где есть что почитать и попробовать.</p><div class="hero-actions"><a class="button" href="/">На главную</a><a class="button secondary" href="/articles">К статьям</a></div></section>'}));
  const pages=[['/','2026-12-17'],['/articles','2026-12-17'],['/about','2026-12-17'],...articles.map(a=>['/articles/'+a.slug,a.updatedAt])];
  await writeFile(path.join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(([url,date])=>`<url><loc>${esc(ORIGIN+url)}</loc><lastmod>${date}</lastmod></url>`).join('')+'</urlset>');
  await writeFile(path.join(out,'robots.txt'),`User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api/\nDisallow: /editorial/\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  return {articles:articles.length,assets:assets.size};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) console.log('Website built:',await buildSite());

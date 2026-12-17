import { APP_PATH } from '../js/release.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,readdir,mkdtemp,rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { publicArticles,contentHash,validateArticle,legacyArticles } from '../server/articles.js';
import { approveArticle } from '../scripts/publish-article.mjs';
import { buildSite } from '../scripts/build-site.mjs';
import { articlePage,articleBody } from '../server/site-pages.js';

const draft = () => ({slug:'test-new-food',status:'draft',createdAt:'2026-12-17',updatedAt:'2026-12-17',title:'Тестовая статья',summary:'Пример для проверки границы публикации',icon:'🌱',category:'start',sections:[{heading:'Раздел',paragraphs:['Проверенный редактором текст.'],sources:['primary']}],sources:[{id:'primary',title:'Первичный источник',url:'https://www.nhs.uk/baby/',accessedAt:'2026-12-17'}],review:{openQuestions:[]}});
const approval = a => ({slug:a.slug,contentHash:contentHash(a),approvedBy:'Test owner',approvedAt:'2026-12-17',approvalNote:'Synthetic test approval, not a real editorial decision'});

test('drafts, incomplete approvals, and changed content cannot enter the public article feed',()=>{
  const a=draft();
  assert.throws(()=>publicArticles([a]),/approval/);
  assert.throws(()=>approveArticle(a,{...approval(a),approvedBy:''}),/approval/);
  assert.throws(()=>approveArticle(a,{...approval(a),contentHash:'old-version'}),/match/);
  const p=approveArticle(a,approval(a));
  assert.equal(publicArticles([p]).length,legacyArticles.length+1);
  p.sections[0].paragraphs[0]='Изменённый после согласования текст';
  assert.throws(()=>publicArticles([p]),/approval/);
});
test('unresolved questions and requests for changes block publication',()=>{
  const a=draft();a.review.openQuestions=['Conflicting guidance'];
  assert.throws(()=>approveArticle(a,approval(a)),/not ready/);
  a.review.openQuestions=[];a.status='needs_changes';
  assert.throws(()=>approveArticle(a,approval(a)),/not ready/);
});
test('health claims need usable citations and sources cannot be executable links',()=>{
  const a=draft();a.sections[0].sources=['missing'];assert.throws(()=>validateArticle(a),/citation/);
  a.sections[0].sources=[];assert.throws(()=>validateArticle(a),/citations/);
  a.sections[0].sources=['primary'];a.sources[0].url='javascript:alert(1)';assert.throws(()=>validateArticle(a),/HTTPS/);
});
test('article content is escaped, including metadata, paragraphs, and source titles',()=>{
  const a=draft();a.title='<img src=x onerror=alert(1)>';a.sections[0].paragraphs=['<script>alert(1)</script>'];a.sources[0].title='" onclick="alert(1)';
  const html=articlePage(a,[]);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!articleBody(a).includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('</script><script>alert'));
});
test('old diary links and Telegram launches keep route and launch parameters; website anchors stay on the site',async()=>{
  const script=await readFile(new URL('../js/site.js',import.meta.url),'utf8');
  function redirect({pathname='/',search='',hash='',initData=''}={}){
    let target=null;
    const context={location:{pathname,search,hash,replace:value=>{target=value;}},window:{Telegram:{WebApp:{initData}},addEventListener(){}},document:{querySelector:()=>null,querySelectorAll:()=>[]}};
    // Routing is evaluated without the unrelated browser theme import.
    vm.runInNewContext(script.replace(/^import .*;$/gm,''),{...context,APP_PATH,applyTheme(){}});return target;
  }
  assert.equal(redirect({hash:'#recipes'}),APP_PATH+'#recipes');
  assert.equal(redirect({hash:'#plan'}),APP_PATH+'#plan');
  assert.equal(redirect({hash:'#more'}),APP_PATH+'#more');
  assert.equal(redirect({search:'?tgWebAppPlatform=ios',hash:'#tgWebAppData=synthetic-test&tgWebAppVersion=8.0'}),APP_PATH+'&tgWebAppPlatform=ios#tgWebAppData=synthetic-test&tgWebAppVersion=8.0');
  assert.equal(redirect({initData:'synthetic-test'}),APP_PATH);
  assert.equal(redirect({hash:'#how-it-works'}),null);
  assert.equal(redirect({pathname:'/app',hash:'#home'}),null);
});
test('public build includes real article HTML and assets but excludes drafts, editor tools, raw content and private files',async()=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'pip-public-site-'));
  try{
    const result=await buildSite(temp);assert.ok(result.articles>=6);
    const entries=await readdir(temp);
    for(const forbidden of ['editorial','server','scripts','tests','content','.env','.git'])assert.ok(!entries.includes(forbidden),forbidden);
    const home=await readFile(path.join(temp,'index.html'),'utf8');
    assert.ok(home.includes('Маленькие шаги.'));assert.ok(home.includes(`href="${APP_PATH}#home"`));
    const app=await readFile(path.join(temp,'app.html'),'utf8');assert.ok(app.includes('js/app.js'));
    const first=await readFile(path.join(temp,'articles/start.html'),'utf8');assert.ok(first.includes(legacyArticles[0].sections[0].paragraphs[0]));assert.ok(first.includes('application/ld+json'));
    const sitemap=await readFile(path.join(temp,'sitemap.xml'),'utf8');assert.ok(sitemap.includes('/articles/start'));assert.ok(!sitemap.includes('/app'));assert.ok(!sitemap.includes('novoe-i-znakomoe'));
    const feed=JSON.parse(await readFile(path.join(temp,'articles/index.json'),'utf8'));assert.equal(feed.length,result.articles);assert.ok(feed.every(a=>!('review'in a)&&!('publication'in a)));
    // Resolve every local asset/navigation link from generated pages. Hash-only and APIs are runtime links.
    for(const filename of ['index.html','articles.html','about.html',...feed.map(a=>'articles/'+a.slug+'.html')]){
      const html=await readFile(path.join(temp,filename),'utf8');
      for(const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)){
        const href=match[1];
        const candidates=href==='/'?['index.html']:[href.slice(1),href.slice(1)+'.html'];
        let found=false;for(const candidate of candidates){try{await readFile(path.join(temp,candidate));found=true;break;}catch{}}
        assert.ok(found,`${filename}: broken local link ${href}`);
      }
    }
  }finally{await rm(temp,{recursive:true,force:true});}
});

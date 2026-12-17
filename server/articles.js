import { createHash } from 'node:crypto';
import { ARTICLES } from '../js/materials.js';

export const CATEGORIES = { start: 'Начало прикорма', safety: 'Безопасность', allergy: 'Аллергены', nutrition: 'Питание и аппетит', diary: 'Дневник с Пипом' };
const legacyCategories = {start:'start', allergy:'allergy', safety:'safety', texture:'safety', avoid:'nutrition', rhythm:'nutrition'};
export const legacyArticles = ARTICLES.map(a => ({
  slug:a.id, title:a.title, summary:a.subtitle, icon:a.icon,
  category:legacyCategories[a.id], updatedAt:'2026-12-05', status:'legacy',
  sections:a.body.map(text=>({paragraphs:[text],sources:['original']})),
  sources:[{id:'original',title:a.source,url:a.url,accessedAt:'2026-12-05'}],
}));
const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s).toISOString().slice(0,10) === s;
const text = (s, limit=10000) => typeof s === 'string' && s.trim().length > 0 && s.length <= limit;
export const contentHash = a => createHash('sha256').update(JSON.stringify({
  slug:a.slug,title:a.title,summary:a.summary,icon:a.icon,category:a.category,
  updatedAt:a.updatedAt,sections:a.sections,sources:a.sources,pip:a.pip||'',
})).digest('hex');

export function validateArticle(a, {published=false}={}) {
  if (!a || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug) || !text(a.title,180) || !text(a.summary,400) || !CATEGORIES[a.category] || !day(a.updatedAt)) throw Error('Invalid article metadata');
  if (!Array.isArray(a.sources) || !a.sources.length || a.sources.length > 30) throw Error('Sources required');
  const ids = new Set();
  for (const s of a.sources) {
    if (!/^[a-z0-9-]+$/.test(s.id) || ids.has(s.id) || !text(s.title,300) || !day(s.accessedAt)) throw Error('Invalid source');
    const u = new URL(s.url);
    if (u.protocol !== 'https:' || u.username || u.password) throw Error('Sources must use HTTPS');
    ids.add(s.id);
  }
  if (!Array.isArray(a.sections) || !a.sections.length || a.sections.length > 40) throw Error('Sections required');
  for (const s of a.sections) {
    if (s.heading !== undefined && !text(s.heading,200)) throw Error('Invalid heading');
    if (!Array.isArray(s.paragraphs) || !s.paragraphs.length || !s.paragraphs.every(p=>text(p))) throw Error('Invalid paragraphs');
    if (!Array.isArray(s.sources) || !s.sources.every(id=>ids.has(id))) throw Error('Unknown citation');
    if (s.kind !== 'product' && !s.sources.length) throw Error('Health statements require citations');
  }
  if (a.pip !== undefined && !text(a.pip,500)) throw Error('Invalid Pip note');
  if (published) {
    const p = a.publication;
    if (a.status !== 'published' || !p || p.decision !== 'approved' || !text(p.approvedBy,100) || !text(p.approvalNote,2000) || !day(p.approvedAt) || p.contentHash !== contentHash(a)) throw Error('Explicit approval of this exact content is required');
    if (a.review?.openQuestions?.length) throw Error('Unresolved review questions');
  } else if (!['draft','needs_changes','published'].includes(a.status)) throw Error('Invalid status');
  return a;
}

export function publicArticles(extra=[]) {
  const result = [...legacyArticles];
  for (const article of extra) {
    validateArticle(article,{published:true});
    if (result.some(a=>a.slug===article.slug)) throw Error('Duplicate article slug');
    result.push(article);
  }
  return result;
}

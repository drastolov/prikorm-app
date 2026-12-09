import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PRODUCTS } from '../js/data.js';
import { SERVING_GUIDES } from '../js/serving.js';
import { validateGuide } from './build-serving.mjs';
import { readerCopyIssues } from './reader-copy.mjs';

const root = new URL('../', import.meta.url);
const rows = PRODUCTS.map(p => {
  const file = new URL(`content/serving/guides/${p.id}.json`, root);
  if (!existsSync(file)) return {id:p.id,name:p.name,status:'missing-guide',runtime:Boolean(SERVING_GUIDES[p.id]),technicalIssues:[]};
  const g = JSON.parse(readFileSync(file, 'utf8'));
  const issues = [];
  if (g.productId !== p.id) issues.push('product-file-ID-mismatch');
  if (!g.source?.url) issues.push('missing-source-URL');
  const ids = new Set();
  let previous = -1;
  for (const s of g.stages || []) {
    if (!s.id || ids.has(s.id)) issues.push(`duplicate-or-empty-stage:${s.id}`);
    ids.add(s.id);
    if (!Number.isFinite(s.minMonths) || s.minMonths < previous || (s.maxMonths != null && s.maxMonths < s.minMonths)) issues.push(`invalid-age:${s.id}`);
    previous=s.minMonths;
    if (!s.summary || !s.details?.length) issues.push(`incomplete-text:${s.id}`);
    if (g.image && s.recommendationStatus !== 'withheld' && (!Number.isInteger(s.panel) || s.panel<0 || s.panel>=g.imagePanels)) issues.push(`invalid-panel:${s.id}`);
  }
  if (!g.stages?.length) issues.push('missing-stages');
  if (g.image) {
    const image=new URL(g.image,root);
    if (!existsSync(image)) issues.push('missing-image-file');
    else {
      const b=readFileSync(image);
      if (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
        if (b.readUInt32BE(16)!==g.imageWidth || b.readUInt32BE(20)!==g.imageHeight) issues.push('image-dimension-mismatch');
      } else issues.push('unexpected-image-format');
    }
    if (g.imageColumns*g.imageRows<g.imagePanels) issues.push('invalid-grid');
  }
  let status='needs-source-and-image-review';
  if (['ready-for-preview','ready-for-app'].includes(g.releaseStatus)) {
    try {validateGuide(g);status=g.releaseStatus;} catch(e) {issues.push(e.message);status='review-invalidated';}
  }
  return {id:p.id,name:p.name,status,ages:g.stages.map(s=>s.label),image:g.image||null,runtime:Boolean(SERVING_GUIDES[p.id]),runtimeMatchesEditorial:JSON.stringify(SERVING_GUIDES[p.id])===JSON.stringify(g),readerCopyIssues:readerCopyIssues(g),technicalIssues:issues};
});
const report={checkedAt:new Date().toISOString(),scope:'Technical inventory only. This script cannot verify medical meaning, actual source viewing or visual correctness.',counts:{products:rows.length,guides:rows.filter(r=>r.status!=='missing-guide').length,images:rows.filter(r=>r.image).length,runtimeGuides:Object.keys(SERVING_GUIDES).length,runtimeImages:Object.values(SERVING_GUIDES).filter(g=>g.image).length,reviewedForPreview:rows.filter(r=>r.status==='ready-for-preview').length,readyForApp:rows.filter(r=>r.status==='ready-for-app').length,missingGuides:rows.filter(r=>r.status==='missing-guide').length,technicalIssueProducts:rows.filter(r=>r.technicalIssues.length).length},products:rows};
report.counts.readerCopyProducts=rows.filter(r=>r.readerCopyIssues?.length).length;
report.counts.readerCopyFindings=rows.reduce((n,r)=>n+(r.readerCopyIssues?.length||0),0);
writeFileSync(new URL('content/serving/reviews/catalog-progress.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.counts,null,2));
for(const r of rows.filter(r=>r.technicalIssues.length)) console.log(r.id+': '+r.technicalIssues.join(', '));

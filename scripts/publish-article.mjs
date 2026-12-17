// Run only after the owner explicitly approves the exact version in the chat.
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateArticle,contentHash,legacyArticles } from '../server/articles.js';
export function approveArticle(draft,approval) {
  validateArticle(draft);
  if(draft.status!=='draft' || draft.review?.openQuestions?.length) throw Error('Draft is not ready for approval');
  if(!approval || approval.slug!==draft.slug || approval.contentHash!==contentHash(draft)) throw Error('Approval does not match this draft');
  if(legacyArticles.some(a=>a.slug===draft.slug)) throw Error('Choose a unique slug');
  const result={...draft,status:'published',publication:{decision:'approved',approvedBy:approval.approvedBy,approvedAt:approval.approvedAt,approvalNote:approval.approvalNote,contentHash:approval.contentHash}};
  validateArticle(result,{published:true});return result;
}
async function publish(){
  const [draftPath,approvalPath]=process.argv.slice(2);
  if(!draftPath||!approvalPath)throw Error('Usage: node scripts/publish-article.mjs <draft.json> <explicit-owner-approval.json>');
  const root=fileURLToPath(new URL('../',import.meta.url));
  const draft=JSON.parse(await readFile(draftPath,'utf8')),approval=JSON.parse(await readFile(approvalPath,'utf8'));
  const published=approveArticle(draft,approval);
  const out=path.join(root,'content/articles/published');await mkdir(out,{recursive:true});
  // Never silently overwrite an existing publication.
  await writeFile(path.join(out,published.slug+'.json'),JSON.stringify(published,null,2)+'\n',{flag:'wx'});
  await writeFile(draftPath,JSON.stringify({...draft,status:'published'},null,2)+'\n');
  console.log('Approved content prepared. Review the diff, run tests, then deploy.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await publish();

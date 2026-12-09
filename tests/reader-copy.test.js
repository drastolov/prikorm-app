import test from 'node:test';
import assert from 'node:assert/strict';
import { readerCopyIssues } from '../scripts/reader-copy.mjs';
import { textFingerprint } from '../scripts/build-serving.mjs';

test('reader copy check catches provenance prose only in rendered fields', () => {
 const g={source:{url:'source'},review:{note:'В источнике указано'},stages:[{id:'6+',summary:'Источник предлагает кусочки.',details:['В исходнике описана подача.']}]};
 assert.deepEqual(readerCopyIssues(g),['6+.summary.0','6+.details.0']);
 assert.deepEqual(readerCopyIssues({source:g.source,review:g.review,stages:[{id:'6+',summary:'Источник железа.',warning:'Когда ребёнок освоит захват, уменьшите кусочки.'}]}),[]);
});

test('new reader copy fingerprint includes the parent-facing note', () => {
 const g={readerCopyVersion:1,source:{url:'source'},stages:[],note:'Проверьте мягкость.'};
 assert.notEqual(textFingerprint(g),textFingerprint({...g,note:'Другая инструкция.'}));
});

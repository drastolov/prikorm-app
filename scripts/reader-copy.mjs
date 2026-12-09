// Check only strings rendered to parents. Provenance remains in editorial metadata.
const editorial = /исходн(?:ик|ая\s+баз|ой\s+баз|ый\s+материал|ом\s+материале)|(?:в|по|из)\s+источник|источник\s+(?:предлагает|допускает|описывает|разрешает|рекомендует|предпочитает|указывает)|(?:для|в)\s+(?:фото(?:графии)?|карточк[ие])\s+(?:выбран|показан|сохранён)|(?:в|на)\s+(?:этой\s+)?(?:схеме|кадре)|редакционн/iu;
export function readerCopyIssues(guide) {
  const issues = [];
  for (const [index, item] of [guide, ...(guide.stages || [])].entries()) {
    for (const field of ['note','title','summary','details','points','warning']) {
      const value = item[field];
      const texts = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
      texts.forEach((text, part) => {
        if (typeof text === 'string' && editorial.test(text)) issues.push(`${index ? item.id : 'guide'}.${field}.${part}`);
      });
    }
  }
  return issues;
}

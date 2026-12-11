// Qualitative food composition only: no adult daily values or unsupported "high" claims.
// Evidence and scope: content/journey/first-week-review.md.
export const NUTRIENTS = {
  iron: { label:'Железо', icon:'Fe', description:'Железо участвует в образовании гемоглобина. Оно содержится в мясе, бобовых и обогащённых детских кашах. Содержание и усвоение зависят от продукта.', source:'https://www.cdc.gov/infant-toddler-nutrition/vitamins-minerals/iron.html', sourceName:'CDC · железо в питании ребёнка' },
  omega3: { label:'Омега-3', icon:'ω3', description:'В жирной рыбе — EPA и DHA. В растительных продуктах — ALA: её превращение в EPA и DHA ограничено. Эти формы не считаются полностью взаимозаменяемыми.', source:'https://ods.od.nih.gov/factsheets/omega3fattyacids-healthprofessional/', sourceName:'NIH · омега-3' },
  omega6: { label:'Омега-6', icon:'ω6', description:'К омега-6 относится линолевая кислота. Эти жирные кислоты есть в ряде растительных масел и орехов. Метка описывает состав, а не рекомендует увеличивать порцию.', source:'https://www.nhs.uk/live-well/eat-well/food-types/different-fats-nutrition/', sourceName:'NHS · источники жирных кислот' },
  fiber: { label:'Клетчатка', icon:'↟', description:'Пищевые волокна содержатся в овощах, бобовых и цельных злаках. Их количество зависит от продукта и обработки. Метка не заменяет разнообразный рацион.', source:'https://www.dietaryguidelines.gov/sites/default/files/2024-08/Food-Sources-Fiber-Standard-508C.pdf', sourceName:'Dietary Guidelines · пищевые источники клетчатки' },
};
const GROUPS = {
  iron: ['p105','p107','p108','p126','p130','p131','p132','p135','p37','p157'],
  omega3: ['p114','p115','p116','p117','p118','p153','p156','p157','p162'],
  omega6: ['p157','p161','p162','p164'],
  fiber: ['p1','p48','p50','p52','p86','p157','p0','p2','p14','p23','p33','p44','p126','p127','p130','p131','p132','p133'],
};
export const nutrientKeys = id => Object.keys(GROUPS).filter(key => GROUPS[key].includes(id));
export const omegaForm = id => ['p153','p156','p157','p162'].includes(id) ? 'ALA · растительная форма' : 'EPA и DHA · из рыбы';

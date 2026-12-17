export const THEMES = {
  berry: {name:'Ягодный',accent:'#aa3454',tint:'#fbe8ed',swatch:'#aa3454'},
  forest: {name:'Лесной',accent:'#306c52',tint:'#e5f1e9',swatch:'#306c52'},
  violet: {name:'Ежевичный',accent:'#43364f',tint:'#efebf2',swatch:'#43364f'},
  tiffany: {name:'Тиффани',accent:'#126b68',tint:'#e1f5f2',swatch:'#81d8d0'},
};
export const PROFILE_PHOTO_LIMIT = 180000;
export const validProfilePhoto = value => value === undefined || value === '' ||
  (typeof value === 'string' && value.length <= PROFILE_PHOTO_LIMIT && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
export function applyTheme(theme, doc=document) {
  const key=THEMES[theme]?theme:'berry',t=THEMES[key];
  doc.documentElement.dataset.theme=key;
  doc.documentElement.style.setProperty('--accent',t.accent);
  doc.documentElement.style.setProperty('--accent-light',t.tint);
  doc.documentElement.style.setProperty('--berry',t.accent);
  try {localStorage.setItem('prikorm-site-theme',key);}catch{}
}

// Shared outline icons keep the same shape on iOS, Android and desktop.
const paths = {
  home: '<path d="m3 10 9-7 9 7v11H3Z"/><path d="M9 21v-8h6v8"/>',
  diary: '<path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z"/><path d="M12 5v15"/>',
  catalog: '<path d="M12 7c-2-2-7-2-9 2-2 4 1 12 5 12 2 0 2-1 4-1s2 1 4 1c4 0 7-8 5-12-2-4-7-4-9-2Z"/><path d="M12 7c0-4 2-6 5-6 0 3-2 5-5 5"/>',
  recipes: '<path d="M7 15a5 5 0 0 1-3-9 5 5 0 0 1 8-2 5 5 0 0 1 8 2 5 5 0 0 1-3 9v6H7Z"/><path d="M7 17h10"/>',
  more: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6M17 2v6M3 11h18"/>',
};

export const icon = name => `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name] || paths.home}</svg>`;

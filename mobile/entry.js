import { initializeNative } from './bridge.js';
try {
  await initializeNative();
  await import('../js/app.js');
} catch {
  document.querySelector('#main').textContent = 'Не удалось открыть дневник. Закройте и снова откройте приложение. Не удаляйте приложение: в нём может оставаться копия данных.';
}
